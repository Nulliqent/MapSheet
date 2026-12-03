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
    {"path": "status", "type": "string", "required": False, "default": None},
    {"path": "sku", "type": "string", "required": False, "default": None},
    {"path": "notes", "type": "string", "required": False, "default": None},
]

MAPPINGS: list[dict[str, Any]] = [
    {"target_path": "status", "source_columns": ["Status"]},
    {"target_path": "sku", "source_columns": ["SKU"]},
    {"target_path": "notes", "source_columns": ["Notes"]},
]


def test_column_rule_trimmed_case_insensitive_exact_match(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_id = upload_xlsx(
        client,
        "status_rows.xlsx",
        {
            "Orders": [
                ["Status", "SKU", "Notes"],
                ["  Subtotal ", "SKU-1", "padded"],
                ["SUBTOTAL", "SKU-2", "upper"],
                ["subtotal", "SKU-3", "lower"],
                ["Subtotal Extra", "SKU-4", "substring must not match"],
                ["Active", "SKU-5", "keep"],
            ]
        },
    )

    res = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Orders",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "ignore_rules": {
                        "manual_rows": [],
                        "manual_ranges": "",
                        "column_rules": [
                            {"column": "Status", "value": "  subtotal  ", "match_empty": False}
                        ],
                    },
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()

    assert body["total_rows"] == 2
    assert [r["sku"] for r in body["records"]] == ["SKU-4", "SKU-5"]
    assert body["ignored_count"] == 3
    assert [r["row_number"] for r in body["ignored_rows"]] == [2, 3, 4]
    for ignored in body["ignored_rows"]:
        assert ignored["reason_type"] == "column_rule"
        assert ignored["rule_column"] == "Status"
        assert ignored["rule_value"] == "subtotal"
        assert ignored["reason_label"] == 'Column rule: Status = "subtotal"'


def test_column_rule_empty_cell_matching(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_id = upload_xlsx(
        client,
        "empty_cells.xlsx",
        {
            "Inventory": [
                ["Status", "SKU", "Notes"],
                ["Active", None, "missing sku"],
                ["Active", "", "empty string sku"],
                ["Active", "   ", "whitespace sku"],
                [None, None, None],
                ["Active", "SKU-100", "valid"],
            ]
        },
    )

    res = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "sheet": "Inventory",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "ignore_rules": {
                        "manual_rows": [],
                        "manual_ranges": "",
                        "column_rules": [
                            {"column": "SKU", "value": "", "match_empty": True}
                        ],
                    },
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()

    assert body["total_rows"] == 1
    assert body["records"] == [{"status": "Active", "sku": "SKU-100", "notes": "valid"}]
    assert body["ignored_count"] == 4

    by_row = {item["row_number"]: item for item in body["ignored_rows"]}
    for row_num in (2, 3, 4):
        assert by_row[row_num]["reason_type"] == "column_rule"
        assert by_row[row_num]["rule_column"] == "SKU"
        assert by_row[row_num]["rule_value"] == ""
        assert by_row[row_num]["reason_label"] == "Column rule: SKU = (empty)"
    # Fully blank row is classified as blank before column rules run
    assert by_row[5]["reason_type"] == "blank"


def test_column_rules_multi_value_and_multi_column_or_combined_and_exported(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_id = upload_xlsx(
        client,
        "multi_rules.xlsx",
        {
            "Items": [
                ["Status", "SKU", "Notes"],
                ["Draft", "SKU-1", "ok"],
                ["Archived", "SKU-2", "ok"],
                ["Active", "SKU-3", "N/A"],
                ["Active", "SKU-4", None],
                ["Active", "SKU-5", "ready"],
            ]
        },
    )

    table_input = {
        "upload_id": upload_id,
        "sheet": "Items",
        "header_row": 1,
        "mappings": MAPPINGS,
        "ignore_rules": {
            "manual_rows": [],
            "manual_ranges": "",
            "column_rules": [
                {"column": "Status", "value": "draft", "match_empty": False},
                {"column": "Status", "value": "archived", "match_empty": False},
                {"column": "Notes", "value": "n/a", "match_empty": False},
                {"column": "Notes", "value": "", "match_empty": True},
            ],
        },
    }

    preview_res = client.post(
        "/api/transform/preview",
        json={"fields": TARGET_FIELDS, "tables": [table_input]},
    )
    assert preview_res.status_code == 200
    preview = preview_res.json()

    assert preview["total_rows"] == 1
    assert preview["records"] == [{"status": "Active", "sku": "SKU-5", "notes": "ready"}]
    assert preview["ignored_count"] == 4
    assert [r["row_number"] for r in preview["ignored_rows"]] == [2, 3, 4, 5]
    assert [r["rule_column"] for r in preview["ignored_rows"]] == [
        "Status",
        "Status",
        "Notes",
        "Notes",
    ]

    for mode in ("skip_invalid", "fallback"):
        export_res = client.post(
            "/api/transform/export",
            json={"fields": TARGET_FIELDS, "tables": [table_input], "mode": mode},
        )
        assert export_res.status_code == 200
        assert export_res.headers.get("x-ignored-rows") == "4"
        assert export_res.json() == [{"status": "Active", "sku": "SKU-5", "notes": "ready"}]


def test_merge_fill_rules_execute_strictly_before_column_ignore_rules(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_id = upload_xlsx(
        client,
        "merged_discontinued.xlsx",
        {
            "Catalog": [
                ["Status", "SKU", "Notes"],
                ["Discontinued", "SKU-1", "legacy a"],
                [None, "SKU-2", "legacy b"],
                [None, "SKU-3", "legacy c"],
                ["Active", "SKU-4", "current a"],
                [None, "SKU-5", "current b"],
            ]
        },
        merges={"Catalog": ["A2:A4", "A5:A6"]},
    )

    column_rules = [{"column": "Status", "value": "discontinued", "match_empty": False}]

    # With vertical Merge Fill confirmed as 'fill', all 3 rows in A2:A4 receive 'Discontinued'
    # and are ignored together as a unit before mapping/validation.
    filled_table = {
        "upload_id": upload_id,
        "sheet": "Catalog",
        "header_row": 1,
        "mappings": MAPPINGS,
        "merge_rules": {
            "default_vertical": "fill",
            "default_horizontal": "keep_blank",
            "column_overrides": {},
            "region_overrides": {},
        },
        "ignore_rules": {
            "manual_rows": [],
            "manual_ranges": "",
            "column_rules": column_rules,
        },
    }

    res_filled = client.post(
        "/api/transform/preview",
        json={"fields": TARGET_FIELDS, "tables": [filled_table]},
    )
    assert res_filled.status_code == 200
    body_filled = res_filled.json()

    assert body_filled["total_rows"] == 2
    assert body_filled["records"] == [
        {"status": "Active", "sku": "SKU-4", "notes": "current a"},
        {"status": "Active", "sku": "SKU-5", "notes": "current b"},
    ]
    assert body_filled["ignored_count"] == 3
    assert [r["row_number"] for r in body_filled["ignored_rows"]] == [2, 3, 4]
    for ignored in body_filled["ignored_rows"]:
        assert ignored["reason_type"] == "column_rule"
        assert ignored["rule_column"] == "Status"
        assert ignored["rule_value"] == "discontinued"
        assert ignored["raw_values"]["Status"] == "Discontinued"

    export_res = client.post(
        "/api/transform/export",
        json={"fields": TARGET_FIELDS, "tables": [filled_table], "mode": "skip_invalid"},
    )
    assert export_res.status_code == 200
    assert export_res.headers.get("x-ignored-rows") == "3"
    assert export_res.json() == [
        {"status": "Active", "sku": "SKU-4", "notes": "current a"},
        {"status": "Active", "sku": "SKU-5", "notes": "current b"},
    ]

    # Contrast: with 'keep_blank', only anchor row 2 has 'Discontinued'; rows 3-4 stay blank & active.
    res_blank = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    **filled_table,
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
    assert res_blank.status_code == 200
    body_blank = res_blank.json()
    assert body_blank["ignored_count"] == 1
    assert [r["row_number"] for r in body_blank["ignored_rows"]] == [2]
    assert [r["sku"] for r in body_blank["records"]] == ["SKU-2", "SKU-3", "SKU-4", "SKU-5"]
