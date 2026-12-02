from __future__ import annotations

import io
import os
import time
from pathlib import Path

from fastapi.testclient import TestClient
from openpyxl import Workbook

from backend.app.main import create_app


def make_xlsx_bytes(sheets: dict[str, list[list[object]]]) -> bytes:
    wb = Workbook()
    first = True
    for name, rows in sheets.items():
        ws = wb.active if first else wb.create_sheet(title=name)
        if first:
            ws.title = name
            first = False
        for row in rows:
            ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    wb.close()
    return buf.getvalue()


def make_client(tmp_path: Path, upload_ttl_seconds: int = 86400) -> TestClient:
    app = create_app(
        db_path=str(tmp_path / "mapsheet.db"),
        upload_dir=str(tmp_path / "uploads"),
        upload_ttl_seconds=upload_ttl_seconds,
    )
    return TestClient(app)


def test_multi_file_xlsx_upload_and_sheet_listing(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    file_a = make_xlsx_bytes(
        {
            "Catalog": [
                ["SKU", "Name", "Price"],
                ["PRD-1", "Widget", 19.5],
                ["PRD-2", "Gadget", 42.0],
            ],
            "Discontinued": [
                ["SKU", "Reason"],
                ["PRD-0", "EOL"],
            ],
        }
    )
    file_b = make_xlsx_bytes(
        {
            "Q4 Pricing": [
                ["Item Code", "Unit Price"],
                ["PRD-3", 99.0],
            ]
        }
    )

    res_a = client.post(
        "/api/uploads",
        files={"file": ("vendor_a.xlsx", file_a, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert res_a.status_code == 201
    body_a = res_a.json()
    assert body_a["upload_id"]
    assert body_a["filename"] == "vendor_a.xlsx"
    assert body_a["sheets"] == [
        {"name": "Catalog", "row_count": 3},
        {"name": "Discontinued", "row_count": 2},
    ]

    res_b = client.post(
        "/api/uploads",
        files={"file": ("vendor_b.xlsx", file_b, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert res_b.status_code == 201
    body_b = res_b.json()
    assert body_b["upload_id"] != body_a["upload_id"]
    assert body_b["filename"] == "vendor_b.xlsx"
    assert body_b["sheets"] == [{"name": "Q4 Pricing", "row_count": 2}]


def test_rejects_non_xlsx_and_corrupted_workbooks(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    uploads_dir = tmp_path / "uploads"

    csv_res = client.post(
        "/api/uploads",
        files={"file": ("products.csv", b"sku,price\nA1,10\n", "text/csv")},
    )
    assert csv_res.status_code == 400
    assert ".xlsx" in csv_res.json()["detail"]

    xls_res = client.post(
        "/api/uploads",
        files={"file": ("legacy.xls", b"binary-xls", "application/vnd.ms-excel")},
    )
    assert xls_res.status_code == 400

    corrupt_res = client.post(
        "/api/uploads",
        files={"file": ("broken.xlsx", b"not a real zip workbook", "application/octet-stream")},
    )
    assert corrupt_res.status_code == 422
    assert "Invalid" in corrupt_res.json()["detail"]

    # Nothing persisted to ephemeral storage for rejected uploads
    assert list(uploads_dir.iterdir()) == []


def test_offset_header_row_preview_skips_blank_rows_and_handles_missing_sheet(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    content = make_xlsx_bytes(
        {
            "Pricing": [
                ["Acme Vendor Export - Q4", None, None],
                [None, None, None],
                ["  SKU  ", "Unit Price", "In Stock"],
                ["PRD-100", 24.5, True],
                [None, "   ", None],
                ["PRD-200", 39.0, False],
            ]
        }
    )
    upload_res = client.post(
        "/api/uploads",
        files={"file": ("acme.xlsx", content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    upload_id = upload_res.json()["upload_id"]

    # Default header_row=1 picks the title banner row
    preview_r1 = client.get(f"/api/uploads/{upload_id}/sheets/Pricing/preview")
    assert preview_r1.status_code == 200
    body_r1 = preview_r1.json()
    assert body_r1["upload_id"] == upload_id
    assert body_r1["sheet"] == "Pricing"
    assert body_r1["header_row"] == 1
    assert body_r1["headers"] == ["Acme Vendor Export - Q4"]
    assert len(body_r1["raw_rows"]) == 6
    assert body_r1["raw_rows"][0] == {"row_number": 1, "cells": ["Acme Vendor Export - Q4", None, None]}

    # Offset header_row=3 extracts actual column headers and counts only non-blank data rows after row 3
    preview_r3 = client.get(f"/api/uploads/{upload_id}/sheets/Pricing/preview?header_row=3")
    assert preview_r3.status_code == 200
    body_r3 = preview_r3.json()
    assert body_r3["header_row"] == 3
    assert body_r3["headers"] == ["SKU", "Unit Price", "In Stock"]
    assert body_r3["total_rows"] == 2
    assert body_r3["raw_rows"][2] == {"row_number": 3, "cells": ["  SKU  ", "Unit Price", "In Stock"]}

    # Unknown sheet returns 404
    missing_sheet = client.get(f"/api/uploads/{upload_id}/sheets/DoesNotExist/preview")
    assert missing_sheet.status_code == 404


def test_delete_source_file_removes_disk_file_and_returns_404_thereafter(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    uploads_dir = tmp_path / "uploads"

    content = make_xlsx_bytes({"Sheet1": [["SKU"], ["A1"]]})
    upload_res = client.post(
        "/api/uploads",
        files={"file": ("remove_me.xlsx", content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    upload_id = upload_res.json()["upload_id"]
    stored_file = uploads_dir / f"{upload_id}.xlsx"
    assert stored_file.is_file()

    del_res = client.delete(f"/api/uploads/{upload_id}")
    assert del_res.status_code == 204
    assert not stored_file.exists()

    # Subsequent delete or preview returns 404
    assert client.delete(f"/api/uploads/{upload_id}").status_code == 404
    assert client.get(f"/api/uploads/{upload_id}/sheets/Sheet1/preview").status_code == 404


def test_ttl_expiry_purges_stale_uploads_automatically(tmp_path: Path) -> None:
    client = make_client(tmp_path, upload_ttl_seconds=60)
    uploads_dir = tmp_path / "uploads"

    content = make_xlsx_bytes({"Sheet1": [["SKU"], ["A1"]]})
    upload_res = client.post(
        "/api/uploads",
        files={"file": ("expiring.xlsx", content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    upload_id = upload_res.json()["upload_id"]
    stored_file = uploads_dir / f"{upload_id}.xlsx"
    assert stored_file.is_file()

    # Backdate file mtime by 120 seconds (beyond 60s TTL)
    stale_ts = time.time() - 120
    os.utime(stored_file, (stale_ts, stale_ts))

    # Accessing preview triggers TTL purge and returns 404
    preview_res = client.get(f"/api/uploads/{upload_id}/sheets/Sheet1/preview")
    assert preview_res.status_code == 404
    assert not stored_file.exists()

