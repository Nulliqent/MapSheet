from __future__ import annotations

import datetime
import io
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


def make_client(tmp_path: Path) -> TestClient:
    app = create_app(
        db_path=str(tmp_path / "wrangler.db"),
        upload_dir=str(tmp_path / "uploads"),
    )
    return TestClient(app)


def upload_xlsx(client: TestClient, filename: str, sheets: dict[str, list[list[object]]]) -> str:
    content = make_xlsx_bytes(sheets)
    res = client.post(
        "/api/uploads",
        files={
            "file": (
                filename,
                content,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert res.status_code == 201
    return res.json()["upload_id"]


def test_one_to_one_concat_trim_casing_and_nested_dot_paths(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    schema_res = client.post(
        "/api/schemas",
        json={
            "name": "Customer Order",
            "fields": [
                {"path": "product.sku", "type": "string", "required": True, "default": None},
                {"path": "customer.full_name", "type": "string", "required": True, "default": None},
                {"path": "customer.contact.email", "type": "string", "required": False, "default": None},
                {"path": "notes.raw", "type": "string", "required": False, "default": None},
            ],
        },
    )
    assert schema_res.status_code == 201
    schema_id = schema_res.json()["id"]

    upload_id = upload_xlsx(
        client,
        "orders.xlsx",
        {
            "Orders": [
                ["Report Banner", None, None, None, None],
                ["SKU", "First Name", "Last Name", "Email", "Notes"],
                ["  prd-101  ", "  Ada ", " Lovelace ", "  ADA@EXAMPLE.COM ", "  keep spaces  "],
                [None, None, "   ", None, None],  # blank row must be skipped
                ["prd-202", "Grace", "Hopper", "Grace@Navy.Mil", "ok"],
            ]
        },
    )

    res = client.post(
        "/api/transform/preview",
        json={
            "schema_id": schema_id,
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Orders",
                    "header_row": 2,
                    "mappings": [
                        {
                            "target_path": "product.sku",
                            "source_columns": ["SKU"],
                            "trim": True,
                            "casing": "upper",
                        },
                        {
                            "target_path": "customer.full_name",
                            "source_columns": ["First Name", "Last Name"],
                            "separator": ", ",
                            "trim": True,
                            "casing": "none",
                        },
                        {
                            "target_path": "customer.contact.email",
                            "source_columns": ["Email"],
                            "trim": True,
                            "casing": "lower",
                        },
                        {
                            "target_path": "notes.raw",
                            "source_columns": ["Notes"],
                            "trim": False,
                            "casing": "none",
                        },
                    ],
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["total_rows"] == 2
    assert body["valid_rows"] == 2
    assert body["invalid_rows"] == 0
    assert body["errors"] == []
    assert body["field_error_summary"] == {}
    assert body["records"] == [
        {
            "product": {"sku": "PRD-101"},
            "customer": {
                "full_name": "Ada, Lovelace",
                "contact": {"email": "ada@example.com"},
            },
            "notes": {"raw": "  keep spaces  "},
        },
        {
            "product": {"sku": "PRD-202"},
            "customer": {
                "full_name": "Grace, Hopper",
                "contact": {"email": "grace@navy.mil"},
            },
            "notes": {"raw": "ok"},
        },
    ]


def test_type_coercions_excel_dates_serial_dates_and_custom_formats(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    upload_id = upload_xlsx(
        client,
        "inventory.xlsx",
        {
            "Items": [
                ["Code", "Qty", "Active", "NativeDate", "SerialDate", "StringDate"],
                [1001, "42.5", "yes", datetime.datetime(2026, 3, 15, 9, 30), 45292, "03/20/2026"],
                [1002, 10, "FALSE", datetime.date(2026, 12, 1), 45293, "2026-07-04"],
            ]
        },
    )

    res = client.post(
        "/api/transform/preview",
        json={
            "fields": [
                {"path": "code", "type": "string", "required": True, "default": None},
                {"path": "qty", "type": "number", "required": True, "default": None},
                {"path": "active", "type": "boolean", "required": True, "default": None},
                {"path": "dates.native_iso", "type": "date", "required": True, "default": None},
                {"path": "dates.serial_custom", "type": "date", "required": True, "default": None},
                {"path": "dates.string_strftime", "type": "date", "required": True, "default": None},
            ],
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Items",
                    "header_row": 1,
                    "mappings": [
                        {"target_path": "code", "source_columns": ["Code"]},
                        {"target_path": "qty", "source_columns": ["Qty"]},
                        {"target_path": "active", "source_columns": ["Active"]},
                        {"target_path": "dates.native_iso", "source_columns": ["NativeDate"]},
                        {
                            "target_path": "dates.serial_custom",
                            "source_columns": ["SerialDate"],
                            "date_format": "DD/MM/YYYY",
                        },
                        {
                            "target_path": "dates.string_strftime",
                            "source_columns": ["StringDate"],
                            "date_format": "%Y/%m/%d",
                        },
                    ],
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["valid_rows"] == 2
    assert body["invalid_rows"] == 0
    assert body["records"] == [
        {
            "code": "1001",
            "qty": 42.5,
            "active": True,
            "dates": {
                "native_iso": "2026-03-15",
                "serial_custom": "01/01/2024",  # Excel serial 45292 -> 2024-01-01
                "string_strftime": "2026/03/20",
            },
        },
        {
            "code": "1002",
            "qty": 10,
            "active": False,
            "dates": {
                "native_iso": "2026-12-01",
                "serial_custom": "02/01/2024",  # Excel serial 45293 -> 2024-01-02
                "string_strftime": "2026/07/04",
            },
        },
    ]


def test_constants_defaults_coercion_errors_and_field_error_summary(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    upload_id = upload_xlsx(
        client,
        "pricing.xlsx",
        {
            "Pricing": [
                ["SKU", "Price", "Currency"],
                ["SKU-1", "19.99", "EUR"],
                ["SKU-2", "N/A", None],
                ["", "bad", ""],
                ["SKU-4", "not-a-num", "GBP"],
            ]
        },
    )

    payload = {
        "fields": [
            {"path": "product.sku", "type": "string", "required": True, "default": None},
            {"path": "product.price", "type": "number", "required": True, "default": None},
            {"path": "product.currency", "type": "string", "required": False, "default": "USD"},
            {"path": "meta.source", "type": "string", "required": True, "default": None},
            {"path": "meta.region", "type": "string", "required": False, "default": None},
        ],
        "tables": [
            {
                "upload_id": upload_id,
                "sheet": "Pricing",
                "header_row": 1,
                "mappings": [
                    {"target_path": "product.sku", "source_columns": ["SKU"]},
                    {"target_path": "product.price", "source_columns": ["Price"]},
                    {"target_path": "product.currency", "source_columns": ["Currency"]},
                    {
                        "target_path": "meta.source",
                        "use_constant": True,
                        "constant_value": "vendor_feed",
                    },
                    {
                        "target_path": "meta.region",
                        "source_columns": ["MissingCol"],
                        "default_value": "US-EAST",
                    },
                ],
            }
        ],
    }

    res = client.post("/api/transform/preview", json=payload)
    assert res.status_code == 200
    body = res.json()
    assert body["total_rows"] == 4
    assert body["valid_rows"] == 1
    assert body["invalid_rows"] == 3

    # Row 1 valid with constant & mapping-level fallback default
    assert body["records"][0] == {
        "product": {"sku": "SKU-1", "price": 19.99, "currency": "EUR"},
        "meta": {"source": "vendor_feed", "region": "US-EAST"},
    }
    # Row 2 uses Target Schema default "USD" for empty currency and null for failed price coercion
    assert body["records"][1] == {
        "product": {"sku": "SKU-2", "price": None, "currency": "USD"},
        "meta": {"source": "vendor_feed", "region": "US-EAST"},
    }

    # Field error summary captures count & first raw sample per field
    summary = body["field_error_summary"]
    assert summary["product.price"]["count"] == 3
    assert summary["product.price"]["sample_raw_value"] == "N/A"
    assert summary["product.sku"]["count"] == 1

    # only_errors=True filters records to only invalid rows
    err_only = client.post("/api/transform/preview", json={**payload, "only_errors": True})
    assert err_only.status_code == 200
    err_body = err_only.json()
    assert len(err_body["records"]) == 3
    assert err_body["total_rows"] == 4
    assert err_body["invalid_rows"] == 3


def test_independent_per_table_mappings_combined_into_single_output_array(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    upload_a = upload_xlsx(
        client,
        "vendor_a.xlsx",
        {
            "Catalog": [
                ["SKU", "Unit Price"],
                ["A-1", 10.0],
                ["A-2", 20.0],
            ]
        },
    )
    upload_b = upload_xlsx(
        client,
        "vendor_b.xlsx",
        {
            "Q4 Pricing": [
                ["Item Code", "Cost"],
                ["B-1", 30.5],
            ]
        },
    )

    res = client.post(
        "/api/transform/preview",
        json={
            "fields": [
                {"path": "product.sku", "type": "string", "required": True, "default": None},
                {"path": "product.price", "type": "number", "required": True, "default": None},
                {"path": "vendor", "type": "string", "required": True, "default": None},
            ],
            "tables": [
                {
                    "upload_id": upload_a,
                    "sheet": "Catalog",
                    "header_row": 1,
                    "mappings": [
                        {"target_path": "product.sku", "source_columns": ["SKU"]},
                        {"target_path": "product.price", "source_columns": ["Unit Price"]},
                        {"target_path": "vendor", "use_constant": True, "constant_value": "Vendor A"},
                    ],
                },
                {
                    "upload_id": upload_b,
                    "sheet": "Q4 Pricing",
                    "header_row": 1,
                    "mappings": [
                        {"target_path": "product.sku", "source_columns": ["Item Code"]},
                        {"target_path": "product.price", "source_columns": ["Cost"]},
                        {"target_path": "vendor", "use_constant": True, "constant_value": "Vendor B"},
                    ],
                },
            ],
            "page": 1,
            "page_size": 2,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["total_rows"] == 3
    assert body["valid_rows"] == 3
    assert body["page"] == 1
    assert body["page_size"] == 2
    assert body["records"] == [
        {"product": {"sku": "A-1", "price": 10.0}, "vendor": "Vendor A"},
        {"product": {"sku": "A-2", "price": 20.0}, "vendor": "Vendor A"},
    ]

    # Page 2 returns the 3rd record from Vendor B
    res_p2 = client.post(
        "/api/transform/preview",
        json={
            "fields": [
                {"path": "product.sku", "type": "string", "required": True, "default": None},
                {"path": "product.price", "type": "number", "required": True, "default": None},
                {"path": "vendor", "type": "string", "required": True, "default": None},
            ],
            "tables": [
                {
                    "upload_id": upload_a,
                    "sheet": "Catalog",
                    "header_row": 1,
                    "mappings": [
                        {"target_path": "product.sku", "source_columns": ["SKU"]},
                        {"target_path": "product.price", "source_columns": ["Unit Price"]},
                        {"target_path": "vendor", "use_constant": True, "constant_value": "Vendor A"},
                    ],
                },
                {
                    "upload_id": upload_b,
                    "sheet": "Q4 Pricing",
                    "header_row": 1,
                    "mappings": [
                        {"target_path": "product.sku", "source_columns": ["Item Code"]},
                        {"target_path": "product.price", "source_columns": ["Cost"]},
                        {"target_path": "vendor", "use_constant": True, "constant_value": "Vendor B"},
                    ],
                },
            ],
            "page": 2,
            "page_size": 2,
        },
    )
    assert res_p2.status_code == 200
    assert res_p2.json()["records"] == [
        {"product": {"sku": "B-1", "price": 30.5}, "vendor": "Vendor B"},
    ]


def test_manual_row_ignores_ranges_and_blank_rows_excluded_before_validation(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    upload_id = upload_xlsx(
        client,
        "catalog_with_notes.xlsx",
        {
            "Catalog": [
                ["SKU", "Price"],  # Row 1 (header)
                ["NOTE: Draft pricing", "not-a-number"],  # Row 2 (manual_rows)
                [None, "   "],  # Row 3 (blank)
                ["SKU-1", "19.99"],  # Row 4 (active valid -> first sample row)
                ["Disclaimer line 1", "bad"],  # Row 5 (manual_ranges 5-6)
                ["Disclaimer line 2", None],  # Row 6 (manual_ranges 5-6)
                ["SKU-2", "not-a-price"],  # Row 7 (active invalid)
                ["SKU-3", "42.00"],  # Row 8 (active valid)
            ]
        },
    )

    fields = [
        {"path": "product.sku", "type": "string", "required": True, "default": None},
        {"path": "product.price", "type": "number", "required": True, "default": None},
    ]
    mappings = [
        {"target_path": "product.sku", "source_columns": ["SKU"]},
        {"target_path": "product.price", "source_columns": ["Price"]},
    ]

    res = client.post(
        "/api/transform/preview",
        json={
            "fields": fields,
            "tables": [
                {
                    "upload_id": upload_id,
                    "source_file": "catalog_with_notes.xlsx",
                    "sheet": "Catalog",
                    "header_row": 1,
                    "mappings": mappings,
                    "ignore_rules": {
                        "manual_rows": [2],
                        "manual_ranges": "1, 5-6, 99, invalid, 8-5",
                        "column_rules": [],
                    },
                }
            ],
            "page": 1,
            "page_size": 25,
        },
    )
    assert res.status_code == 200
    body = res.json()

    # Only rows 4, 7, 8 remain active; invalid values on ignored rows 2, 5, 6 do not trigger errors
    assert body["total_rows"] == 3
    assert body["valid_rows"] == 2
    assert body["invalid_rows"] == 1
    assert [m["row_number"] for m in body["row_meta"]] == [4, 7, 8]
    assert [e["row_number"] for e in body["errors"]] == [7]
    assert body["records"] == [
        {"product": {"sku": "SKU-1", "price": 19.99}},
        {"product": {"sku": "SKU-2", "price": None}},
        {"product": {"sku": "SKU-3", "price": 42.0}},
    ]

    # Ignored rows metadata (header row 1 is never included)
    assert body["ignored_count"] == 4
    assert [(r["row_number"], r["reason_type"], r["reason_label"]) for r in body["ignored_rows"]] == [
        (2, "manual", "Manual"),
        (3, "blank", "Blank row"),
        (5, "manual", "Manual"),
        (6, "manual", "Manual"),
    ]
    assert body["ignored_rows"][0]["source_file"] == "catalog_with_notes.xlsx"
    assert body["ignored_rows"][0]["sheet"] == "Catalog"
    assert body["ignored_rows"][0]["table_id"] == f"{upload_id}::Catalog"
    assert body["ignored_rows"][0]["raw_values"] == {"SKU": "NOTE: Draft pricing", "Price": "not-a-number"}

    # Step 3 live Row 1 sample preview (page=1, page_size=1) skips ignored & blank rows
    sample_res = client.post(
        "/api/transform/preview",
        json={
            "fields": fields,
            "tables": [
                {
                    "upload_id": upload_id,
                    "source_file": "catalog_with_notes.xlsx",
                    "sheet": "Catalog",
                    "header_row": 1,
                    "mappings": mappings,
                    "ignore_rules": {
                        "manual_rows": [2],
                        "manual_ranges": "5-6",
                        "column_rules": [],
                    },
                }
            ],
            "page": 1,
            "page_size": 1,
        },
    )
    assert sample_res.status_code == 200
    sample_body = sample_res.json()
    assert sample_body["records"] == [{"product": {"sku": "SKU-1", "price": 19.99}}]
    assert sample_body["row_meta"][0]["row_number"] == 4

    # Backward-compatible default when ignore_rules is omitted: blank rows are still excluded
    default_res = client.post(
        "/api/transform/preview",
        json={
            "fields": fields,
            "tables": [
                {
                    "upload_id": upload_id,
                    "source_file": "catalog_with_notes.xlsx",
                    "sheet": "Catalog",
                    "header_row": 1,
                    "mappings": mappings,
                }
            ],
            "page": 1,
            "page_size": 25,
        },
    )
    assert default_res.status_code == 200
    default_body = default_res.json()
    assert default_body["ignored_count"] == 1
    assert default_body["ignored_rows"][0]["row_number"] == 3
    assert default_body["ignored_rows"][0]["reason_type"] == "blank"
    assert default_body["total_rows"] == 6

