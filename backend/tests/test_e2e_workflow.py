from __future__ import annotations

import datetime as dt
import io
import json
from pathlib import Path

from fastapi.testclient import TestClient
from openpyxl import Workbook

from backend.app.main import create_app


def _make_multi_sheet_xlsx() -> bytes:
    wb = Workbook()
    ws1 = wb.active
    ws1.title = "Prices"
    ws1.append(["Vendor Q4 Report"])  # Row 1 banner
    ws1.append([])  # Row 2 blank
    ws1.append(["SKU", "Variant", "Unit Cost", "Launch Dt", "PromoCode"])  # Row 3 header
    ws1.append(["  prd-100 ", "blk", 42.5, dt.date(2026, 11, 15), "FALL26"])
    ws1.append([None, None, None, None, None])  # Blank row skipped automatically
    ws1.append(["prd-101", "wht", "N/A", "2026-12-01", ""])  # Invalid number row

    ws2 = wb.create_sheet("Catalog")
    ws2.append(["ProductCode", "PriceUSD", "ReleaseDate"])  # Row 1 header
    ws2.append(["prd-200", 19.99, dt.date(2026, 10, 1)])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_full_four_step_mapsheet_workflow_end_to_end(tmp_path: Path) -> None:
    static_dir = tmp_path / "static"
    static_dir.mkdir()
    (static_dir / "index.html").write_text("<html><body>MapSheet</body></html>", encoding="utf-8")

    app = create_app(
        db_path=str(tmp_path / "mapsheet.db"),
        upload_dir=str(tmp_path / "uploads"),
        static_dir=str(static_dir),
    )
    client = TestClient(app)

    # SPA root + health
    assert client.get("/").status_code == 200
    assert client.get("/api/health").json() == {"status": "ok"}

    # Step 1: Infer & create Target Schema
    infer_res = client.post(
        "/api/schemas/infer",
        json={
            "sample": {
                "product": {
                    "sku": "PRD-100-BLK",
                    "price": 42.5,
                    "effectiveDate": "2026-11-15",
                    "currency": "USD",
                }
            }
        },
    )
    assert infer_res.status_code == 200
    inferred_fields = infer_res.json()["fields"]

    schema_res = client.post(
        "/api/schemas",
        json={"name": "Product Catalog E2E", "fields": inferred_fields},
    )
    assert schema_res.status_code == 201
    schema_id = schema_res.json()["id"]

    # Step 2: Upload multi-sheet .xlsx Source File & preview offset header row
    xlsx_bytes = _make_multi_sheet_xlsx()
    up_res = client.post(
        "/api/uploads",
        files={
            "file": (
                "vendor_q4.xlsx",
                xlsx_bytes,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert up_res.status_code == 201
    upload_id = up_res.json()["upload_id"]
    assert [s["name"] for s in up_res.json()["sheets"]] == ["Prices", "Catalog"]

    preview_prices = client.get(f"/api/uploads/{upload_id}/sheets/Prices/preview?header_row=3")
    assert preview_prices.status_code == 200
    assert preview_prices.json()["headers"] == ["SKU", "Variant", "Unit Cost", "Launch Dt", "PromoCode"]

    # Step 3: Save a Mapping Profile (without PromoCode) and auto-match with drift detection
    prices_mappings = [
        {
            "target_path": "product.sku",
            "source_columns": ["SKU", "Variant"],
            "separator": "-",
            "trim": True,
            "casing": "upper",
        },
        {"target_path": "product.price", "source_columns": ["Unit Cost"]},
        {
            "target_path": "product.effectiveDate",
            "source_columns": ["Launch Dt"],
            "date_format": "YYYY-MM-DD",
        },
        {
            "target_path": "product.currency",
            "use_constant": True,
            "constant_value": "USD",
        },
    ]
    prof_res = client.post(
        "/api/profiles",
        json={
            "name": "Vendor A Monthly",
            "schema_id": schema_id,
            "source_headers": ["SKU", "Variant", "Unit Cost", "Launch Dt"],
            "mappings": prices_mappings,
        },
    )
    assert prof_res.status_code == 201

    match_res = client.post(
        "/api/profiles/match",
        json={
            "schema_id": schema_id,
            "source_headers": ["SKU", "Variant", "Unit Cost", "Launch Dt", "PromoCode"],
        },
    )
    assert match_res.status_code == 200
    matches = match_res.json()
    assert len(matches) == 1
    assert matches[0]["overlap_percent"] == 100
    assert matches[0]["new_columns"] == ["PromoCode"]
    assert matches[0]["missing_columns"] == []

    # Step 4: Multi-sheet union preview + export (skip_invalid vs fallback)
    catalog_mappings = [
        {"target_path": "product.sku", "source_columns": ["ProductCode"], "casing": "upper"},
        {"target_path": "product.price", "source_columns": ["PriceUSD"]},
        {"target_path": "product.effectiveDate", "source_columns": ["ReleaseDate"]},
        {"target_path": "product.currency", "use_constant": True, "constant_value": "USD"},
    ]
    tables_payload = [
        {
            "upload_id": upload_id,
            "source_file": "vendor_q4.xlsx",
            "sheet": "Prices",
            "header_row": 3,
            "mappings": prices_mappings,
        },
        {
            "upload_id": upload_id,
            "source_file": "vendor_q4.xlsx",
            "sheet": "Catalog",
            "header_row": 1,
            "mappings": catalog_mappings,
        },
    ]

    prev_res = client.post(
        "/api/transform/preview",
        json={"schema_id": schema_id, "tables": tables_payload, "page": 1, "page_size": 10},
    )
    assert prev_res.status_code == 200
    prev_data = prev_res.json()
    assert prev_data["total_rows"] == 3  # blank row skipped
    assert prev_data["valid_rows"] == 2
    assert prev_data["invalid_rows"] == 1

    # Export skipping invalid rows (pretty)
    exp_skip = client.post(
        "/api/transform/export",
        json={"schema_id": schema_id, "tables": tables_payload, "mode": "skip_invalid", "pretty": True},
    )
    assert exp_skip.status_code == 200
    assert exp_skip.headers["X-Total-Records"] == "2"
    assert exp_skip.headers["X-Skipped-Rows"] == "1"
    exported_records = json.loads(exp_skip.text)
    assert exported_records == [
        {
            "product": {
                "sku": "PRD-100-BLK",
                "price": 42.5,
                "effectiveDate": "2026-11-15",
                "currency": "USD",
            }
        },
        {
            "product": {
                "sku": "PRD-200",
                "price": 19.99,
                "effectiveDate": "2026-10-01",
                "currency": "USD",
            }
        },
    ]

    # Export fallback minified
    exp_fallback = client.post(
        "/api/transform/export",
        json={"schema_id": schema_id, "tables": tables_payload, "mode": "fallback", "pretty": False},
    )
    assert exp_fallback.status_code == 200
    assert "\n" not in exp_fallback.text
    assert len(json.loads(exp_fallback.text)) == 3
