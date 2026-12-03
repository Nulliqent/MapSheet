from __future__ import annotations

import io
import json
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


def test_multi_sheet_and_multi_file_union_skips_blank_rows_and_reports_row_meta(
    tmp_path: Path,
) -> None:
    client = make_client(tmp_path)

    schema_res = client.post(
        "/api/schemas",
        json={
            "name": "Unified Orders",
            "fields": [
                {"path": "order.id", "type": "string", "required": True, "default": None},
                {"path": "order.amount", "type": "number", "required": True, "default": None},
                {"path": "order.currency", "type": "string", "required": False, "default": "USD"},
            ],
        },
    )
    assert schema_res.status_code == 201
    schema_id = schema_res.json()["id"]

    # File A: two worksheets, with blank rows and one invalid row
    upload_a = upload_xlsx(
        client,
        "north_america.xlsx",
        {
            "US": [
                ["OrderID", "Total", "Curr"],
                ["US-1", "100.50", "USD"],
                [None, None, None],  # completely blank -> skipped
                ["   ", "", None],  # whitespace-only -> skipped
                ["US-2", "not-a-number", None],  # invalid amount, default currency
            ],
            "CA": [
                ["Banner row", None, None],
                ["ID", "Amt", "Currency"],
                ["CA-1", 55, "CAD"],
                [None, None, None],  # blank -> skipped
            ],
        },
    )

    # File B: second workbook with different column headers and a missing required field
    upload_b = upload_xlsx(
        client,
        "europe.xlsx",
        {
            "EU_Orders": [
                ["Ref", "Price", "Cur"],
                ["EU-1", "210", "EUR"],
                ["", "88", "EUR"],  # missing required order.id -> invalid
            ]
        },
    )

    tables = [
        {
            "upload_id": upload_a,
            "source_file": "north_america.xlsx",
            "sheet": "US",
            "header_row": 1,
            "mappings": [
                {"target_path": "order.id", "source_columns": ["OrderID"]},
                {"target_path": "order.amount", "source_columns": ["Total"]},
                {"target_path": "order.currency", "source_columns": ["Curr"]},
            ],
        },
        {
            "upload_id": upload_a,
            "source_file": "north_america.xlsx",
            "sheet": "CA",
            "header_row": 2,
            "mappings": [
                {"target_path": "order.id", "source_columns": ["ID"]},
                {"target_path": "order.amount", "source_columns": ["Amt"]},
                {"target_path": "order.currency", "source_columns": ["Currency"]},
            ],
        },
        {
            "upload_id": upload_b,
            "source_file": "europe.xlsx",
            "sheet": "EU_Orders",
            "header_row": 1,
            "mappings": [
                {"target_path": "order.id", "source_columns": ["Ref"]},
                {"target_path": "order.amount", "source_columns": ["Price"]},
                {"target_path": "order.currency", "source_columns": ["Cur"]},
            ],
        },
    ]

    # Preview page 1 (page_size=3): should union all 5 non-blank rows across 3 tables
    res_p1 = client.post(
        "/api/transform/preview",
        json={"schema_id": schema_id, "tables": tables, "page": 1, "page_size": 3},
    )
    assert res_p1.status_code == 200
    body1 = res_p1.json()
    assert body1["total_rows"] == 5
    assert body1["valid_rows"] == 3
    assert body1["invalid_rows"] == 2
    assert body1["filtered_total"] == 5
    assert len(body1["records"]) == 3
    assert len(body1["row_meta"]) == 3

    # Check per-row metadata aligns 1:1 with page 1 records
    assert body1["row_meta"][0]["source_file"] == "north_america.xlsx"
    assert body1["row_meta"][0]["sheet"] == "US"
    assert body1["row_meta"][0]["row_number"] == 2
    assert body1["row_meta"][0]["is_valid"] is True
    assert body1["row_meta"][0]["errors"] == []

    # Row index 1 is US-2 (excel row 5, since rows 3 and 4 were blank)
    assert body1["row_meta"][1]["source_file"] == "north_america.xlsx"
    assert body1["row_meta"][1]["sheet"] == "US"
    assert body1["row_meta"][1]["row_number"] == 5
    assert body1["row_meta"][1]["is_valid"] is False
    assert len(body1["row_meta"][1]["errors"]) == 1
    assert body1["row_meta"][1]["errors"][0]["target_path"] == "order.amount"

    # Row index 2 is CA-1 (excel row 3)
    assert body1["row_meta"][2]["sheet"] == "CA"
    assert body1["row_meta"][2]["row_number"] == 3
    assert body1["row_meta"][2]["is_valid"] is True

    # Page 1 errors are scoped to page 1 rows, while field_error_summary remains global
    assert len(body1["errors"]) == 1
    assert body1["errors"][0]["target_path"] == "order.amount"
    assert set(body1["field_error_summary"].keys()) == {"order.amount", "order.id"}

    # Preview with only_errors=True returns only the 2 invalid rows with aligned row_meta
    res_err = client.post(
        "/api/transform/preview",
        json={
            "schema_id": schema_id,
            "tables": tables,
            "page": 1,
            "page_size": 10,
            "only_errors": True,
        },
    )
    assert res_err.status_code == 200
    err_body = res_err.json()
    assert err_body["total_rows"] == 5
    assert err_body["valid_rows"] == 3
    assert err_body["invalid_rows"] == 2
    assert err_body["filtered_total"] == 2
    assert len(err_body["records"]) == 2
    assert len(err_body["row_meta"]) == 2
    assert [m["source_file"] for m in err_body["row_meta"]] == [
        "north_america.xlsx",
        "europe.xlsx",
    ]
    assert [m["sheet"] for m in err_body["row_meta"]] == ["US", "EU_Orders"]
    assert err_body["row_meta"][1]["errors"][0]["target_path"] == "order.id"


def test_export_fallback_vs_skip_invalid_and_pretty_vs_minified(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    upload_a = upload_xlsx(
        client,
        "batch_a.xlsx",
        {
            "Sheet1": [
                ["SKU", "Qty", "Tag"],
                ["SKU-1", "10", "active"],
                [None, None, None],  # blank -> skipped
                ["SKU-2", "bad-qty", None],  # invalid qty -> null in fallback, omitted in skip_invalid
            ]
        },
    )
    upload_b = upload_xlsx(
        client,
        "batch_b.xlsx",
        {
            "Sheet2": [
                ["Code", "Count", "Label"],
                ["SKU-3", 25, "featured"],
                ["", 5, "orphan"],  # missing required SKU -> invalid
            ]
        },
    )

    base_payload = {
        "fields": [
            {"path": "item.sku", "type": "string", "required": True, "default": None},
            {"path": "item.qty", "type": "number", "required": True, "default": None},
            {"path": "item.tag", "type": "string", "required": False, "default": "general"},
        ],
        "tables": [
            {
                "upload_id": upload_a,
                "sheet": "Sheet1",
                "header_row": 1,
                "mappings": [
                    {"target_path": "item.sku", "source_columns": ["SKU"]},
                    {"target_path": "item.qty", "source_columns": ["Qty"]},
                    {"target_path": "item.tag", "source_columns": ["Tag"]},
                ],
            },
            {
                "upload_id": upload_b,
                "sheet": "Sheet2",
                "header_row": 1,
                "mappings": [
                    {"target_path": "item.sku", "source_columns": ["Code"]},
                    {"target_path": "item.qty", "source_columns": ["Count"]},
                    {"target_path": "item.tag", "source_columns": ["Label"]},
                ],
            },
        ],
    }

    # 1. Default mode=fallback, pretty=True
    res_fallback_pretty = client.post(
        "/api/transform/export",
        json={**base_payload, "mode": "fallback", "pretty": True},
    )
    assert res_fallback_pretty.status_code == 200
    assert res_fallback_pretty.headers["content-type"].startswith("application/json")
    assert res_fallback_pretty.headers["x-total-records"] == "4"
    assert res_fallback_pretty.headers["x-skipped-rows"] == "0"
    assert "\n  {" in res_fallback_pretty.text  # pretty-printed with indent=2

    expected_fallback = [
        {"item": {"sku": "SKU-1", "qty": 10, "tag": "active"}},
        {"item": {"sku": "SKU-2", "qty": None, "tag": "general"}},
        {"item": {"sku": "SKU-3", "qty": 25, "tag": "featured"}},
        {"item": {"sku": None, "qty": 5, "tag": "orphan"}},
    ]
    assert json.loads(res_fallback_pretty.text) == expected_fallback

    # 2. mode=skip_invalid, pretty=False (minified)
    res_skip_min = client.post(
        "/api/transform/export",
        json={**base_payload, "mode": "skip_invalid", "pretty": False},
    )
    assert res_skip_min.status_code == 200
    assert res_skip_min.headers["content-type"].startswith("application/json")
    assert res_skip_min.headers["x-total-records"] == "2"
    assert res_skip_min.headers["x-skipped-rows"] == "2"
    assert "\n" not in res_skip_min.text  # minified compact JSON

    expected_skip = [
        {"item": {"sku": "SKU-1", "qty": 10, "tag": "active"}},
        {"item": {"sku": "SKU-3", "qty": 25, "tag": "featured"}},
    ]
    assert res_skip_min.text == json.dumps(expected_skip, separators=(",", ":"))


def test_export_uses_field_default_on_fallback_and_handles_missing_upload(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    upload_id = upload_xlsx(
        client,
        "defaults.xlsx",
        {
            "Data": [
                ["Name", "Score"],
                ["Alice", "invalid-score"],
            ]
        },
    )

    res = client.post(
        "/api/transform/export",
        json={
            "fields": [
                {"path": "name", "type": "string", "required": True, "default": None},
                {"path": "score", "type": "number", "required": True, "default": 0},
            ],
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Data",
                    "header_row": 1,
                    "mappings": [
                        {"target_path": "name", "source_columns": ["Name"]},
                        {"target_path": "score", "source_columns": ["Score"]},
                    ],
                }
            ],
            "mode": "fallback",
            "pretty": True,
        },
    )
    assert res.status_code == 200
    assert json.loads(res.text) == [{"name": "Alice", "score": 0}]

    # Missing upload_id returns 404
    res_404 = client.post(
        "/api/transform/export",
        json={
            "fields": [{"path": "name", "type": "string", "required": True, "default": None}],
            "tables": [
                {
                    "upload_id": "00000000-0000-0000-0000-000000000000",
                    "sheet": "Data",
                    "header_row": 1,
                    "mappings": [],
                }
            ],
        },
    )
    assert res_404.status_code == 404


def test_coercion_error_coerces_string_fallback_default_to_target_type(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    upload_id = upload_xlsx(
        client,
        "string_fallback.xlsx",
        {
            "Data": [
                ["Name", "Score", "BadFallback"],
                ["Alice", "not-a-number", "also-bad"],
            ]
        },
    )

    res = client.post(
        "/api/transform/export",
        json={
            "fields": [
                {"path": "name", "type": "string", "required": True, "default": None},
                {"path": "score", "type": "number", "required": True, "default": None},
                {"path": "bad_fallback", "type": "number", "required": False, "default": None},
            ],
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Data",
                    "header_row": 1,
                    "mappings": [
                        {"target_path": "name", "source_columns": ["Name"]},
                        {
                            "target_path": "score",
                            "source_columns": ["Score"],
                            "default_value": "0",
                        },
                        {
                            "target_path": "bad_fallback",
                            "source_columns": ["BadFallback"],
                            "default_value": "still-not-a-number",
                        },
                    ],
                }
            ],
            "mode": "fallback",
            "pretty": True,
        },
    )
    assert res.status_code == 200
    records = json.loads(res.text)
    assert records == [{"name": "Alice", "score": 0, "bad_fallback": None}]
    assert type(records[0]["score"]) is int


def test_export_excludes_manual_and_blank_ignored_rows_in_both_modes_with_header(
    tmp_path: Path,
) -> None:
    client = make_client(tmp_path)

    upload_id = upload_xlsx(
        client,
        "orders_cleanup.xlsx",
        {
            "Orders": [
                ["OrderID", "Amount"],  # Row 1 (header)
                ["NOTE: Internal only", "999"],  # Row 2 (manual_rows)
                [None, None],  # Row 3 (blank)
                ["ORD-1", "100"],  # Row 4 (active valid)
                ["ORD-2", "not-a-number"],  # Row 5 (active invalid)
                ["FOOTER-A", "0"],  # Row 6 (manual_ranges 6-7)
                ["FOOTER-B", "0"],  # Row 7 (manual_ranges 6-7)
                ["ORD-3", "250.5"],  # Row 8 (active valid)
            ]
        },
    )

    payload_base = {
        "fields": [
            {"path": "order.id", "type": "string", "required": True, "default": None},
            {"path": "order.amount", "type": "number", "required": True, "default": None},
        ],
        "tables": [
            {
                "upload_id": upload_id,
                "source_file": "orders_cleanup.xlsx",
                "sheet": "Orders",
                "header_row": 1,
                "mappings": [
                    {"target_path": "order.id", "source_columns": ["OrderID"]},
                    {"target_path": "order.amount", "source_columns": ["Amount"]},
                ],
                "ignore_rules": {
                    "manual_rows": [2],
                    "manual_ranges": "6-7",
                    "column_rules": [],
                },
            }
        ],
        "pretty": True,
    }

    # Mode 1: skip_invalid -> excludes 4 ignored rows AND skips 1 invalid active row (ORD-2)
    res_skip = client.post("/api/transform/export", json={**payload_base, "mode": "skip_invalid"})
    assert res_skip.status_code == 200
    assert res_skip.headers["X-Total-Records"] == "2"
    assert res_skip.headers["X-Skipped-Rows"] == "1"
    assert res_skip.headers["X-Ignored-Rows"] == "4"
    assert json.loads(res_skip.text) == [
        {"order": {"id": "ORD-1", "amount": 100}},
        {"order": {"id": "ORD-3", "amount": 250.5}},
    ]

    # Mode 2: fallback -> keeps invalid active row (ORD-2 with null fallback), still excludes all 4 ignored rows
    res_fallback = client.post("/api/transform/export", json={**payload_base, "mode": "fallback"})
    assert res_fallback.status_code == 200
    assert res_fallback.headers["X-Total-Records"] == "3"
    assert res_fallback.headers["X-Skipped-Rows"] == "0"
    assert res_fallback.headers["X-Ignored-Rows"] == "4"
    assert json.loads(res_fallback.text) == [
        {"order": {"id": "ORD-1", "amount": 100}},
        {"order": {"id": "ORD-2", "amount": None}},
        {"order": {"id": "ORD-3", "amount": 250.5}},
    ]

