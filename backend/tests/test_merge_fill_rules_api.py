from __future__ import annotations

import io
from pathlib import Path
from typing import Any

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
            for rng in merges[name]:
                ws.merge_cells(rng)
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


def upload_xlsx(
    client: TestClient,
    filename: str,
    sheets: dict[str, list[list[object]]],
    merges: dict[str, list[str]] | None = None,
) -> str:
    content = make_xlsx_bytes(sheets, merges=merges)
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


TARGET_FIELDS: list[dict[str, Any]] = [
    {"path": "region", "type": "string", "required": False, "default": None},
    {"path": "category", "type": "string", "required": False, "default": None},
    {"path": "sku", "type": "string", "required": True, "default": None},
    {"path": "price", "type": "number", "required": False, "default": None},
]

MAPPINGS: list[dict[str, Any]] = [
    {"target_path": "region", "source_columns": ["Region"]},
    {"target_path": "category", "source_columns": ["Category"]},
    {"target_path": "sku", "source_columns": ["SKU"]},
    {"target_path": "price", "source_columns": ["Price"]},
]


def test_unconfirmed_and_keep_blank_leave_non_anchor_cells_blank(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_id = upload_xlsx(
        client,
        "merged_catalog.xlsx",
        {
            "Catalog": [
                ["Region", "Category", "SKU", "Price"],
                ["EMEA", "Audio", "SKU-1", 10.0],
                [None, None, "SKU-2", 20.0],
                ["--- APAC ---", None, None, None],
                ["APAC", "Video", "SKU-3", 30.0],
            ]
        },
        merges={"Catalog": ["A2:A3", "B2:B3", "A4:D4"]},
    )

    # 1. Omitted merge_rules (implicitly unconfirmed): non-anchor cells stay null, banner row stays active
    res_omitted = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Catalog",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                }
            ],
        },
    )
    assert res_omitted.status_code == 200
    body_omitted = res_omitted.json()
    assert body_omitted["ignored_count"] == 0
    assert body_omitted["total_rows"] == 4
    assert body_omitted["records"][0] == {"region": "EMEA", "category": "Audio", "sku": "SKU-1", "price": 10.0}
    assert body_omitted["records"][1] == {"region": None, "category": None, "sku": "SKU-2", "price": 20.0}
    assert body_omitted["records"][2] == {"region": "--- APAC ---", "category": None, "sku": None, "price": None}

    # 2. Explicit keep_blank for both directions: identical blank preservation on non-anchor cells
    res_keep_blank = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Catalog",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "merge_rules": {
                        "default_vertical": "keep_blank",
                        "default_horizontal": "keep_blank",
                        "column_overrides": {},
                        "region_overrides": {},
                    },
                }
            ],
        },
    )
    assert res_keep_blank.status_code == 200
    body_kb = res_keep_blank.json()
    assert body_kb["ignored_count"] == 0
    assert body_kb["records"] == body_omitted["records"]


def test_vertical_fill_and_horizontal_ignore_row_in_preview_and_export(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_id = upload_xlsx(
        client,
        "regional_sales.xlsx",
        {
            "Sales": [
                ["Region", "Category", "SKU", "Price"],
                ["EMEA", "Audio", "SKU-1", 10.0],
                [None, None, "SKU-2", 20.0],
                [None, "Video", "SKU-3", 30.0],
                ["--- APAC SECTION ---", None, None, None],
                ["APAC", "Audio", "SKU-4", "not-a-number"],
            ]
        },
        merges={"Sales": ["A2:A4", "B2:B3", "A5:D5"]},
    )

    merge_rules = {
        "default_vertical": "fill",
        "default_horizontal": "ignore_row",
        "column_overrides": {},
        "region_overrides": {},
    }

    # Preview reflects filled vertical cells and excludes horizontal banner row
    preview_res = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "source_file": "regional_sales.xlsx",
                    "sheet": "Sales",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "merge_rules": merge_rules,
                }
            ],
        },
    )
    assert preview_res.status_code == 200
    body = preview_res.json()
    assert body["total_rows"] == 4
    assert body["valid_rows"] == 3
    assert body["invalid_rows"] == 1
    assert body["ignored_count"] == 1
    assert body["ignored_rows"] == [
        {
            "table_id": f"{upload_id}::Sales",
            "upload_id": upload_id,
            "source_file": "regional_sales.xlsx",
            "sheet": "Sales",
            "row_number": 5,
            "reason_type": "horizontal_merge",
            "reason_label": "Merged banner (A5:D5)",
            "rule_column": None,
            "rule_value": None,
            "raw_values": {
                "Region": "--- APAC SECTION ---",
                "Category": None,
                "SKU": None,
                "Price": None,
            },
        }
    ]
    assert body["records"] == [
        {"region": "EMEA", "category": "Audio", "sku": "SKU-1", "price": 10.0},
        {"region": "EMEA", "category": "Audio", "sku": "SKU-2", "price": 20.0},
        {"region": "EMEA", "category": "Video", "sku": "SKU-3", "price": 30.0},
        {"region": "APAC", "category": "Audio", "sku": "SKU-4", "price": None},
    ]

    # Export in fallback mode: filled values present, banner row excluded, X-Ignored-Rows=1
    export_fallback = client.post(
        "/api/transform/export",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Sales",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "merge_rules": merge_rules,
                }
            ],
            "mode": "fallback",
        },
    )
    assert export_fallback.status_code == 200
    assert export_fallback.headers["X-Ignored-Rows"] == "1"
    assert export_fallback.headers["X-Total-Records"] == "4"
    assert export_fallback.json()[1] == {"region": "EMEA", "category": "Audio", "sku": "SKU-2", "price": 20.0}
    assert export_fallback.json()[2] == {"region": "EMEA", "category": "Video", "sku": "SKU-3", "price": 30.0}

    # Export in skip_invalid mode: excludes both ignored banner row and invalid row 6
    export_skip = client.post(
        "/api/transform/export",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Sales",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "merge_rules": merge_rules,
                }
            ],
            "mode": "skip_invalid",
        },
    )
    assert export_skip.status_code == 200
    assert export_skip.headers["X-Ignored-Rows"] == "1"
    assert export_skip.headers["X-Skipped-Rows"] == "1"
    assert export_skip.headers["X-Total-Records"] == "3"
    assert [r["sku"] for r in export_skip.json()] == ["SKU-1", "SKU-2", "SKU-3"]


def test_horizontal_fill_across_propagates_anchor_value_across_columns(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_id = upload_xlsx(
        client,
        "horizontal_fill.xlsx",
        {
            "Sheet1": [
                ["Region", "Category", "SKU", "Price"],
                ["GLOBAL", None, "SKU-1", 15.0],
            ]
        },
        merges={"Sheet1": ["A2:B2"]},
    )

    res = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Sheet1",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "merge_rules": {
                        "default_vertical": "keep_blank",
                        "default_horizontal": "fill",
                        "column_overrides": {},
                        "region_overrides": {},
                    },
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ignored_count"] == 0
    assert body["records"] == [
        {"region": "GLOBAL", "category": "GLOBAL", "sku": "SKU-1", "price": 15.0},
    ]


def test_merge_override_precedence_region_over_column_over_direction_default(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_id = upload_xlsx(
        client,
        "precedence.xlsx",
        {
            "Catalog": [
                ["Region", "Category", "SKU", "Price"],
                ["EMEA", "Audio", "SKU-1", 10.0],
                [None, None, "SKU-2", 20.0],
                ["APAC", "Video", "SKU-3", 30.0],
                [None, None, "SKU-4", 40.0],
                ["--- SECTION BREAK ---", None, None, None],
            ]
        },
        merges={"Catalog": ["A2:A3", "B2:B3", "A4:A5", "B4:B5", "A6:D6"]},
    )

    # Direction defaults: vertical=fill, horizontal=keep_blank
    # Column override: Region=keep_blank (overrides vertical default for A2:A3 & A4:A5)
    # Region overrides: A4:A5=fill (overrides Region column override), A6:D6=ignore_row (overrides horizontal default)
    res = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Catalog",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "merge_rules": {
                        "default_vertical": "fill",
                        "default_horizontal": "keep_blank",
                        "column_overrides": {"Region": "keep_blank"},
                        "region_overrides": {
                            "A4:A5": "fill",
                            "A6:D6": "ignore_row",
                        },
                    },
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["total_rows"] == 4
    assert body["ignored_count"] == 1
    assert body["ignored_rows"][0]["row_number"] == 6
    assert body["ignored_rows"][0]["reason_type"] == "horizontal_merge"
    assert body["ignored_rows"][0]["reason_label"] == "Merged banner (A6:D6)"

    assert body["records"] == [
        # Row 2: anchor cells
        {"region": "EMEA", "category": "Audio", "sku": "SKU-1", "price": 10.0},
        # Row 3: Region kept blank (column_overrides beat default_vertical), Category filled (default_vertical)
        {"region": None, "category": "Audio", "sku": "SKU-2", "price": 20.0},
        # Row 4: anchor cells
        {"region": "APAC", "category": "Video", "sku": "SKU-3", "price": 30.0},
        # Row 5: Region filled (region_overrides A4:A5 beat column_overrides), Category filled (default_vertical)
        {"region": "APAC", "category": "Video", "sku": "SKU-4", "price": 40.0},
    ]
