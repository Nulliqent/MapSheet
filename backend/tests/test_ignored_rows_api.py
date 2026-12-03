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
    {"path": "sku", "type": "string", "required": True, "default": None},
    {"path": "status", "type": "string", "required": False, "default": None},
    {"path": "amount", "type": "number", "required": True, "default": None},
]

MAPPINGS: list[dict[str, Any]] = [
    {"target_path": "sku", "source_columns": ["SKU"]},
    {"target_path": "status", "source_columns": ["Status"]},
    {"target_path": "amount", "source_columns": ["Amount"]},
]


def test_preview_reports_all_four_ignored_reason_types_with_full_payload(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_id = upload_xlsx(
        client,
        "audit_all_reasons.xlsx",
        {
            "Orders": [
                ["SKU", "Status", "Amount"],
                ["Q1 Section Banner", None, None],  # Row 2: horizontal_merge A2:C2
                [None, None, None],  # Row 3: blank
                ["SKU-MANUAL", "Draft", 10],  # Row 4: manual
                ["SKU-SUB", "Subtotal", 999],  # Row 5: column_rule (value)
                ["SKU-EMPTY", "", 50],  # Row 6: column_rule (empty)
                ["SKU-VALID", "Active", 120],  # Row 7: valid Output Record
                ["SKU-BAD", "Active", "not-a-number"],  # Row 8: invalid Output Record
            ]
        },
        merges={"Orders": ["A2:C2"]},
    )

    res = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "source_file": "audit_all_reasons.xlsx",
                    "sheet": "Orders",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "merge_rules": {
                        "default_vertical": "keep_blank",
                        "default_horizontal": "ignore_row",
                        "column_overrides": {},
                        "region_overrides": {},
                    },
                    "ignore_rules": {
                        "manual_rows": [4],
                        "manual_ranges": "",
                        "column_rules": [
                            {"column": "Status", "value": "Subtotal", "match_empty": False},
                            {"column": "Status", "value": "", "match_empty": True},
                        ],
                    },
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()

    # Ignored rows are never conflated with valid/invalid Output Record counts
    assert body["total_rows"] == 2
    assert body["valid_rows"] == 1
    assert body["invalid_rows"] == 1
    assert body["ignored_count"] == 5

    ignored_by_row = {item["row_number"]: item for item in body["ignored_rows"]}
    assert set(ignored_by_row.keys()) == {2, 3, 4, 5, 6}

    # 1. horizontal_merge
    row2 = ignored_by_row[2]
    assert row2["table_id"] == f"{upload_id}::Orders"
    assert row2["upload_id"] == upload_id
    assert row2["source_file"] == "audit_all_reasons.xlsx"
    assert row2["sheet"] == "Orders"
    assert row2["reason_type"] == "horizontal_merge"
    assert row2["reason_label"] == "Merged banner (A2:C2)"
    assert row2["rule_column"] is None
    assert row2["rule_value"] is None
    assert row2["raw_values"]["SKU"] == "Q1 Section Banner"

    # 2. blank
    row3 = ignored_by_row[3]
    assert row3["reason_type"] == "blank"
    assert row3["reason_label"] == "Blank row"
    assert row3["rule_column"] is None
    assert row3["rule_value"] is None

    # 3. manual
    row4 = ignored_by_row[4]
    assert row4["reason_type"] == "manual"
    assert row4["reason_label"] == "Manual"
    assert row4["rule_column"] is None
    assert row4["rule_value"] is None
    assert row4["raw_values"] == {"SKU": "SKU-MANUAL", "Status": "Draft", "Amount": 10}

    # 4a. column_rule (exact value)
    row5 = ignored_by_row[5]
    assert row5["reason_type"] == "column_rule"
    assert row5["reason_label"] == 'Column rule: Status = "Subtotal"'
    assert row5["rule_column"] == "Status"
    assert row5["rule_value"] == "Subtotal"
    assert row5["raw_values"] == {"SKU": "SKU-SUB", "Status": "Subtotal", "Amount": 999}

    # 4b. column_rule (empty cell)
    row6 = ignored_by_row[6]
    assert row6["reason_type"] == "column_rule"
    assert row6["reason_label"] == "Column rule: Status = (empty)"
    assert row6["rule_column"] == "Status"
    assert row6["rule_value"] == ""
    assert row6["raw_values"]["SKU"] == "SKU-EMPTY"


def test_preview_aggregates_ignored_rows_across_multiple_source_tables(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_us = upload_xlsx(
        client,
        "orders_us.xlsx",
        {
            "US_Q1": [
                ["SKU", "Status", "Amount"],
                ["US-1", "Active", 100],
                ["US-DROP", "Cancelled", 45],  # Row 3: column_rule
                ["US-NOTE", "Note", 0],  # Row 4: manual
            ]
        },
    )
    upload_eu = upload_xlsx(
        client,
        "orders_eu.xlsx",
        {
            "EU_Q1": [
                ["SKU", "Status", "Amount"],
                ["Europe Section", None, None],  # Row 2: horizontal_merge A2:C2
                [None, None, None],  # Row 3: blank
                ["EU-1", "Active", 250],
                ["EU-BAD", "Active", "bad"],  # Row 5: invalid Output Record
            ]
        },
        merges={"EU_Q1": ["A2:C2"]},
    )

    res = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_us,
                    "source_file": "orders_us.xlsx",
                    "sheet": "US_Q1",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "ignore_rules": {
                        "manual_rows": [4],
                        "manual_ranges": "",
                        "column_rules": [
                            {"column": "Status", "value": "Cancelled", "match_empty": False}
                        ],
                    },
                },
                {
                    "upload_id": upload_eu,
                    "source_file": "orders_eu.xlsx",
                    "sheet": "EU_Q1",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "merge_rules": {
                        "default_vertical": "keep_blank",
                        "default_horizontal": "ignore_row",
                        "column_overrides": {},
                        "region_overrides": {},
                    },
                },
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()

    assert body["total_rows"] == 3
    assert body["valid_rows"] == 2
    assert body["invalid_rows"] == 1
    assert body["ignored_count"] == 4

    ignored_keys = [
        (item["source_file"], item["sheet"], item["row_number"], item["reason_type"])
        for item in body["ignored_rows"]
    ]
    assert ignored_keys == [
        ("orders_us.xlsx", "US_Q1", 3, "column_rule"),
        ("orders_us.xlsx", "US_Q1", 4, "manual"),
        ("orders_eu.xlsx", "EU_Q1", 2, "horizontal_merge"),
        ("orders_eu.xlsx", "EU_Q1", 3, "blank"),
    ]


def test_restoring_manual_row_and_removing_column_rule_updates_preview_counts(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    upload_id = upload_xlsx(
        client,
        "restore_flow.xlsx",
        {
            "Orders": [
                ["SKU", "Status", "Amount"],
                ["SKU-1", "Active", 100],
                ["SKU-2", "Draft", 200],  # Row 3: manual
                ["SKU-3", "Subtotal", 300],  # Row 4: column_rule
            ]
        },
    )

    # Initial request: rows 3 & 4 ignored
    initial_res = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "source_file": "restore_flow.xlsx",
                    "sheet": "Orders",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "ignore_rules": {
                        "manual_rows": [3],
                        "manual_ranges": "",
                        "column_rules": [
                            {"column": "Status", "value": "Subtotal", "match_empty": False}
                        ],
                    },
                }
            ],
        },
    )
    assert initial_res.status_code == 200
    initial_body = initial_res.json()
    assert initial_body["total_rows"] == 1
    assert initial_body["ignored_count"] == 2

    # After restoring row 3 and removing the Status = "Subtotal" rule
    restored_res = client.post(
        "/api/transform/preview",
        json={
            "fields": TARGET_FIELDS,
            "tables": [
                {
                    "upload_id": upload_id,
                    "source_file": "restore_flow.xlsx",
                    "sheet": "Orders",
                    "header_row": 1,
                    "mappings": MAPPINGS,
                    "ignore_rules": {
                        "manual_rows": [],
                        "manual_ranges": "",
                        "column_rules": [],
                    },
                }
            ],
        },
    )
    assert restored_res.status_code == 200
    restored_body = restored_res.json()
    assert restored_body["total_rows"] == 3
    assert restored_body["valid_rows"] == 3
    assert restored_body["ignored_count"] == 0
    assert restored_body["ignored_rows"] == []
    assert [r["sku"] for r in restored_body["records"]] == ["SKU-1", "SKU-2", "SKU-3"]
