from __future__ import annotations

import io
import os
import time
from pathlib import Path

from fastapi.testclient import TestClient
from openpyxl import Workbook

from backend.app.main import create_app


def make_xlsx_bytes(
    sheets: dict[str, list[list[object]]],
    merges: dict[str, list[str]] | None = None,
) -> bytes:
    wb = Workbook()
    first = True
    for name, rows in sheets.items():
        ws = wb.active if first else wb.create_sheet(title=name)
        if first:
            ws.title = name
            first = False
        for row in rows:
            ws.append(row)
        if merges and name in merges:
            for cell_range in merges[name]:
                ws.merge_cells(cell_range)
    buf = io.BytesIO()
    wb.save(buf)
    wb.close()
    return buf.getvalue()


def make_client(tmp_path: Path, upload_ttl_seconds: int = 86400) -> TestClient:
    app = create_app(
        db_path=str(tmp_path / "wrangler.db"),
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


def test_sheet_preview_pagination_beyond_first_page_and_bounds_validation(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    rows: list[list[object]] = [["SKU", "Name"]]
    for idx in range(1, 75):
        rows.append([f"SKU-{idx:03d}", f"Product {idx}"])

    content = make_xlsx_bytes({"Inventory": rows})
    upload_res = client.post(
        "/api/uploads",
        files={"file": ("large.xlsx", content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert upload_res.status_code == 201
    upload_id = upload_res.json()["upload_id"]

    # Default pagination: page=1, page_size=50
    page1_res = client.get(f"/api/uploads/{upload_id}/sheets/Inventory/preview")
    assert page1_res.status_code == 200
    page1 = page1_res.json()
    assert page1["page"] == 1
    assert page1["page_size"] == 50
    assert page1["total_sheet_rows"] == 75
    assert page1["total_rows"] == 74
    assert page1["merged_regions"] == []
    assert len(page1["raw_rows"]) == 50
    assert page1["raw_rows"][0]["row_number"] == 1
    assert page1["raw_rows"][-1]["row_number"] == 50

    # Page 2 returns remaining 25 rows (51..75)
    page2_res = client.get(f"/api/uploads/{upload_id}/sheets/Inventory/preview?page=2&page_size=50")
    assert page2_res.status_code == 200
    page2 = page2_res.json()
    assert page2["page"] == 2
    assert page2["page_size"] == 50
    assert page2["total_sheet_rows"] == 75
    assert page2["total_rows"] == 74
    assert len(page2["raw_rows"]) == 25
    assert page2["raw_rows"][0] == {"row_number": 51, "cells": ["SKU-050", "Product 50"]}
    assert page2["raw_rows"][-1] == {"row_number": 75, "cells": ["SKU-074", "Product 74"]}

    # Custom page_size=20, page=3 returns rows 41..60
    custom_res = client.get(f"/api/uploads/{upload_id}/sheets/Inventory/preview?page=3&page_size=20")
    assert custom_res.status_code == 200
    custom = custom_res.json()
    assert custom["page"] == 3
    assert custom["page_size"] == 20
    assert len(custom["raw_rows"]) == 20
    assert custom["raw_rows"][0]["row_number"] == 41
    assert custom["raw_rows"][-1]["row_number"] == 60

    # Beyond last page returns empty raw_rows cleanly
    beyond_res = client.get(f"/api/uploads/{upload_id}/sheets/Inventory/preview?page=10&page_size=50")
    assert beyond_res.status_code == 200
    beyond = beyond_res.json()
    assert beyond["raw_rows"] == []
    assert beyond["total_sheet_rows"] == 75
    assert beyond["page"] == 10

    # Validation bounds: page_size > 200 or page < 1 rejected with 422
    assert client.get(f"/api/uploads/{upload_id}/sheets/Inventory/preview?page_size=201").status_code == 422
    assert client.get(f"/api/uploads/{upload_id}/sheets/Inventory/preview?page=0").status_code == 422


def test_sheet_preview_detects_merged_regions_excludes_above_header_and_reevaluates_on_header_change(
    tmp_path: Path,
) -> None:
    client = make_client(tmp_path)

    content = make_xlsx_bytes(
        {
            "Regional": [
                ["Q4 Regional Catalog", None, None, None],  # Row 1: merged A1:D1
                ["Prepared by Ops", None, None, None],      # Row 2: merged A2:D2
                ["Region", "SKU", "Notes", "Extra"],        # Row 3: actual header row
                ["EMEA", "PRD-1", "Standard", "A"],         # Row 4: vertical merge A4:A6 anchor
                [None, "PRD-2", "Standard", "B"],           # Row 5: non-anchor (remains None)
                [None, "PRD-3", "Standard", "C"],           # Row 6: non-anchor (remains None)
                ["--- APAC Section ---", None, None, None], # Row 7: horizontal merge A7:D7
                ["APAC", "PRD-4", "Hold", None],            # Row 8: block merge C8:D9 anchor
                ["APAC", "PRD-5", None, None],              # Row 9: block merge non-anchor
            ]
        },
        merges={
            "Regional": [
                "A1:D1",
                "A2:D2",
                "A4:A6",
                "A7:D7",
                "C8:D9",
            ]
        },
    )

    upload_res = client.post(
        "/api/uploads",
        files={"file": ("regional.xlsx", content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert upload_res.status_code == 201
    upload_id = upload_res.json()["upload_id"]

    # With header_row=3: A1:D1 and A2:D2 (max_row <= 3) are excluded;
    # A4:A6 (vertical), A7:D7 (horizontal), and C8:D9 (block) are detected
    res_h3 = client.get(f"/api/uploads/{upload_id}/sheets/Regional/preview?header_row=3")
    assert res_h3.status_code == 200
    body_h3 = res_h3.json()
    assert body_h3["headers"] == ["Region", "SKU", "Notes", "Extra"]
    assert body_h3["merged_regions"] == [
        {
            "id": "A4:A6",
            "min_row": 4,
            "max_row": 6,
            "min_col": 1,
            "max_col": 1,
            "direction": "vertical",
            "anchor_value": "EMEA",
            "column_header": "Region",
        },
        {
            "id": "A7:D7",
            "min_row": 7,
            "max_row": 7,
            "min_col": 1,
            "max_col": 4,
            "direction": "horizontal",
            "anchor_value": "--- APAC Section ---",
            "column_header": "Region",
        },
        {
            "id": "C8:D9",
            "min_row": 8,
            "max_row": 9,
            "min_col": 3,
            "max_col": 4,
            "direction": "block",
            "anchor_value": "Hold",
            "column_header": "Notes",
        },
    ]
    # Non-anchor cells in raw_rows must NOT be silently filled
    row5 = next(r for r in body_h3["raw_rows"] if r["row_number"] == 5)
    assert row5["cells"][0] is None

    # Re-evaluate with header_row=1: A1:D1 excluded (max_row == 1), A2:D2 now included
    res_h1 = client.get(f"/api/uploads/{upload_id}/sheets/Regional/preview?header_row=1")
    assert res_h1.status_code == 200
    region_ids_h1 = [r["id"] for r in res_h1.json()["merged_regions"]]
    assert region_ids_h1 == ["A2:D2", "A4:A6", "A7:D7", "C8:D9"]

    # Re-evaluate with header_row=6: A1:D1, A2:D2, and A4:A6 (max_row == 6) are all excluded
    res_h6 = client.get(f"/api/uploads/{upload_id}/sheets/Regional/preview?header_row=6")
    assert res_h6.status_code == 200
    region_ids_h6 = [r["id"] for r in res_h6.json()["merged_regions"]]
    assert region_ids_h6 == ["A7:D7", "C8:D9"]


