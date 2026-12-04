from __future__ import annotations

from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
import datetime
import io
from pathlib import Path
from typing import Any, Callable, Optional

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter
import zipfile

MAX_XLSX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024
MAX_XLSX_ZIP_ENTRIES = 2000


class InvalidWorkbookError(ValueError):
    """Raised when uploaded bytes cannot be parsed as a valid .xlsx workbook."""


def _serialize_cell(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, (datetime.datetime, datetime.date)):
        return value.isoformat()
    if isinstance(value, (bool, int, float, str)):
        return value
    return str(value)


def _is_blank_row(row: tuple[Any, ...] | list[Any]) -> bool:
    for cell in row:
        if cell is None:
            continue
        if isinstance(cell, str) and cell.strip() == "":
            continue
        return False
    return True


def _extract_headers(row: tuple[Any, ...] | list[Any]) -> list[str]:
    serialized = ["" if cell is None else str(cell).strip() for cell in row]
    while serialized and serialized[-1] == "":
        serialized.pop()
    return [col if col else f"Column {idx}" for idx, col in enumerate(serialized, start=1)]


def _parse_row_range_token(token: str) -> Iterable[int]:
    if "-" not in token:
        try:
            val = int(token)
        except ValueError:
            return ()
        return (val,) if val >= 1 else ()

    start_raw, end_raw = token.split("-", 1)
    try:
        start = int(start_raw.strip())
        end = int(end_raw.strip())
    except ValueError:
        return ()
    if start < 1 or end < start:
        return ()
    # Cap absurdly huge accidental ranges to 100k rows
    return range(start, min(end, start + 100_000) + 1)


def parse_row_ranges(spec: str | None) -> set[int]:
    """Parse 1-based row numbers and ranges like '2, 5-8, 12' into a set of ints."""
    result: set[int] = set()
    if not spec:
        return result
    for part in spec.split(","):
        token = part.strip()
        if token:
            result.update(_parse_row_range_token(token))
    return result


def _classify_merge_direction(min_row: int, max_row: int, min_col: int, max_col: int) -> str:
    if min_col == max_col and max_row > min_row:
        return "vertical"
    if min_row == max_row and max_col > min_col:
        return "horizontal"
    return "block"


def _extract_merged_regions(
    ws: Any,
    header_row: int,
    headers: list[str],
) -> list[dict[str, Any]]:
    regions: list[dict[str, Any]] = []
    for rng in ws.merged_cells.ranges:
        # Only flag merged regions intersecting data rows (row > header_row)
        if rng.max_row <= header_row:
            continue
        anchor_val = ws.cell(row=rng.min_row, column=rng.min_col).value
        col_idx = rng.min_col - 1
        col_header = headers[col_idx] if 0 <= col_idx < len(headers) else None
        region_id = (
            f"{get_column_letter(rng.min_col)}{rng.min_row}:"
            f"{get_column_letter(rng.max_col)}{rng.max_row}"
        )
        regions.append(
            {
                "id": region_id,
                "min_row": rng.min_row,
                "max_row": rng.max_row,
                "min_col": rng.min_col,
                "max_col": rng.max_col,
                "direction": _classify_merge_direction(
                    rng.min_row, rng.max_row, rng.min_col, rng.max_col
                ),
                "anchor_value": _serialize_cell(anchor_val),
                "column_header": col_header,
            }
        )
    regions.sort(key=lambda r: (r["min_row"], r["min_col"]))
    return regions


def resolve_merge_action(
    region: dict[str, Any],
    merge_rules: Optional[dict[str, Any]],
) -> str:
    if not merge_rules:
        return "unconfirmed"
    region_overrides = merge_rules.get("region_overrides") or {}
    if region["id"] in region_overrides:
        return str(region_overrides[region["id"]])
    col_overrides = merge_rules.get("column_overrides") or {}
    col_header = region.get("column_header")
    if col_header and col_header in col_overrides:
        return str(col_overrides[col_header])
    if region["direction"] == "horizontal":
        return str(merge_rules.get("default_horizontal") or "unconfirmed")
    return str(merge_rules.get("default_vertical") or "unconfirmed")


def _fill_merged_region(
    region: dict[str, Any],
    raw_lookup: dict[int, list[Any]],
    row_lookup: dict[int, list[Any]],
    header_row: int,
) -> None:
    anchor_row = raw_lookup.get(region["min_row"])
    anchor_col_idx = region["min_col"] - 1
    anchor_raw = (
        anchor_row[anchor_col_idx]
        if anchor_row is not None and 0 <= anchor_col_idx < len(anchor_row)
        else None
    )
    start_row = max(region["min_row"], header_row + 1)
    for r in range(start_row, region["max_row"] + 1):
        cells = row_lookup.get(r)
        if cells is None:
            continue
        if len(cells) < region["max_col"]:
            cells.extend([None] * (region["max_col"] - len(cells)))
        for c in range(region["min_col"], region["max_col"] + 1):
            cells[c - 1] = anchor_raw


def _mark_ignored_merge_rows(
    region: dict[str, Any],
    header_row: int,
    horizontal_ignored_rows: dict[int, str],
) -> None:
    start_row = max(region["min_row"], header_row + 1)
    for r in range(start_row, region["max_row"] + 1):
        horizontal_ignored_rows[r] = region["id"]


def apply_merge_fill_rules(
    raw_grid: list[tuple[int, list[Any]]],
    merged_regions: list[dict[str, Any]],
    header_row: int,
    merge_rules: Optional[dict[str, Any]],
) -> tuple[list[tuple[int, list[Any]]], dict[int, str]]:
    """Apply confirmed Merge Fill Rules to a raw worksheet grid without mutating input.

    Returns ``(filled_grid, horizontal_ignored_rows)`` where ``horizontal_ignored_rows``
    maps 1-based data row numbers to the merged region ID that flagged them.
    """
    filled_grid: list[tuple[int, list[Any]]] = [(r_num, list(cells)) for r_num, cells in raw_grid]
    row_lookup = {r_num: cells for r_num, cells in filled_grid}
    raw_lookup = {r_num: cells for r_num, cells in raw_grid}
    horizontal_ignored_rows: dict[int, str] = {}

    for region in merged_regions:
        action = resolve_merge_action(region, merge_rules)
        if action == "fill":
            _fill_merged_region(region, raw_lookup, row_lookup, header_row)
        elif action == "ignore_row":
            _mark_ignored_merge_rows(region, header_row, horizontal_ignored_rows)

    return filled_grid, horizontal_ignored_rows


def _normalize_match_value(value: Any) -> tuple[bool, str]:
    """Return (is_empty, normalized_lowercase_trimmed_str)."""
    if value is None:
        return True, ""
    text = str(value).strip()
    if text == "":
        return True, ""
    return False, text.lower()


@dataclass(frozen=True)
class RowIgnoreContext:
    """Immutable row context passed to composable Row Ignore Rule evaluators."""

    row_number: int
    cells: list[Any]
    values: dict[str, Any]
    serialized_values: dict[str, Any]
    horizontal_ignored_rows: dict[int, str]
    manual_row_set: set[int]
    column_rules: list[dict[str, Any]]


RowIgnoreEvaluator = Callable[[RowIgnoreContext], Optional[dict[str, Any]]]


def _evaluate_blank_row(ctx: RowIgnoreContext) -> Optional[dict[str, Any]]:
    if not _is_blank_row(ctx.cells):
        return None
    return {
        "row_number": ctx.row_number,
        "reason_type": "blank",
        "reason_label": "Blank row",
        "rule_column": None,
        "rule_value": None,
        "raw_values": ctx.serialized_values,
    }


def _evaluate_horizontal_merge_row(ctx: RowIgnoreContext) -> Optional[dict[str, Any]]:
    region_id = ctx.horizontal_ignored_rows.get(ctx.row_number)
    if region_id is None:
        return None
    return {
        "row_number": ctx.row_number,
        "reason_type": "horizontal_merge",
        "reason_label": f"Merged banner ({region_id})",
        "rule_column": None,
        "rule_value": None,
        "raw_values": ctx.serialized_values,
    }


def _evaluate_manual_row(ctx: RowIgnoreContext) -> Optional[dict[str, Any]]:
    if ctx.row_number not in ctx.manual_row_set:
        return None
    return {
        "row_number": ctx.row_number,
        "reason_type": "manual",
        "reason_label": "Manual",
        "rule_column": None,
        "rule_value": None,
        "raw_values": ctx.serialized_values,
    }


def _evaluate_column_rules(ctx: RowIgnoreContext) -> Optional[dict[str, Any]]:
    for rule in ctx.column_rules:
        col_name = rule.get("column")
        if not col_name or col_name not in ctx.values:
            continue
        is_empty, norm_val = _normalize_match_value(ctx.values[col_name])
        match_empty = bool(rule.get("match_empty"))
        target_raw = str(rule.get("value") or "").strip()
        if match_empty or target_raw == "":
            if is_empty:
                return {
                    "row_number": ctx.row_number,
                    "reason_type": "column_rule",
                    "reason_label": f"Column rule: {col_name} = (empty)",
                    "rule_column": str(col_name),
                    "rule_value": "",
                    "raw_values": ctx.serialized_values,
                }
        elif not is_empty and norm_val == target_raw.lower():
            return {
                "row_number": ctx.row_number,
                "reason_type": "column_rule",
                "reason_label": f'Column rule: {col_name} = "{target_raw}"',
                "rule_column": str(col_name),
                "rule_value": target_raw,
                "raw_values": ctx.serialized_values,
            }
    return None


_ROW_IGNORE_EVALUATORS: tuple[RowIgnoreEvaluator, ...] = (
    _evaluate_blank_row,
    _evaluate_horizontal_merge_row,
    _evaluate_manual_row,
    _evaluate_column_rules,
)


def evaluate_row_ignore_reason(
    ctx: RowIgnoreContext,
    evaluators: tuple[RowIgnoreEvaluator, ...] = _ROW_IGNORE_EVALUATORS,
) -> Optional[dict[str, Any]]:
    """Evaluate ordered Row Ignore Rule evaluators and return the first match, if any."""
    for evaluator in evaluators:
        ignored = evaluator(ctx)
        if ignored is not None:
            return ignored
    return None


def _check_uncompressed_size(content: bytes) -> None:
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            infolist = archive.infolist()
            if len(infolist) > MAX_XLSX_ZIP_ENTRIES:
                raise InvalidWorkbookError("Workbook contains too many archive entries.")
            total = sum(info.file_size for info in infolist)
    except zipfile.BadZipFile as exc:
        raise InvalidWorkbookError("Invalid or corrupted .xlsx workbook.") from exc
    if total > MAX_XLSX_UNCOMPRESSED_BYTES:
        raise InvalidWorkbookError("Workbook expands beyond the allowed uncompressed size.")


def inspect_workbook_bytes(content: bytes) -> list[dict[str, Any]]:
    if not content:
        raise InvalidWorkbookError("Uploaded .xlsx file is empty.")
    _check_uncompressed_size(content)
    try:
        wb = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    except Exception as exc:
        raise InvalidWorkbookError("Invalid or corrupted .xlsx workbook.") from exc

    try:
        sheets: list[dict[str, Any]] = []
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            non_blank_rows = sum(1 for row in ws.iter_rows(values_only=True) if not _is_blank_row(row))
            sheets.append({"name": sheet_name, "row_count": non_blank_rows})
        return sheets
    finally:
        wb.close()


@contextmanager
def _open_worksheet(path: Path, sheet_name: str) -> Iterator[Any]:
    try:
        wb = load_workbook(path, read_only=False, data_only=True)
    except Exception as exc:
        raise InvalidWorkbookError("Invalid or corrupted .xlsx workbook.") from exc

    try:
        if sheet_name not in wb.sheetnames:
            raise KeyError(f"Source Table '{sheet_name}' not found.")
        yield wb[sheet_name]
    finally:
        wb.close()


def _collect_preview_rows(
    ws: Any,
    header_row: int,
) -> tuple[list[tuple[int, tuple[Any, ...]]], list[str], int]:
    all_rows: list[tuple[int, tuple[Any, ...]]] = []
    headers: list[str] = []
    total_data_rows = 0

    for row_number, row in enumerate(ws.iter_rows(values_only=True), start=1):
        all_rows.append((row_number, row))
        if row_number == header_row:
            headers = _extract_headers(row)
        elif row_number > header_row and not _is_blank_row(row):
            total_data_rows += 1

    return all_rows, headers, total_data_rows


def preview_sheet(
    path: Path,
    sheet_name: str,
    header_row: int = 1,
    page: int = 1,
    page_size: int = 50,
) -> dict[str, Any]:
    if header_row < 1:
        raise ValueError("header_row must be >= 1.")
    if page < 1:
        raise ValueError("page must be >= 1.")
    if page_size < 1:
        raise ValueError("page_size must be >= 1.")

    with _open_worksheet(path, sheet_name) as ws:
        all_rows, headers, total_data_rows = _collect_preview_rows(ws, header_row)
        merged_regions = _extract_merged_regions(ws, header_row=header_row, headers=headers)

    start_idx = (page - 1) * page_size
    page_slice = all_rows[start_idx : start_idx + page_size]
    raw_rows = [
        {"row_number": row_number, "cells": [_serialize_cell(cell) for cell in row]}
        for row_number, row in page_slice
    ]

    return {
        "sheet": sheet_name,
        "header_row": header_row,
        "headers": headers,
        "raw_rows": raw_rows,
        "total_rows": total_data_rows,
        "total_sheet_rows": len(all_rows),
        "page": page,
        "page_size": page_size,
        "merged_regions": merged_regions,
    }


def _read_raw_grid(
    ws: Any,
    header_row: int,
) -> tuple[list[tuple[int, list[Any]]], list[str]]:
    raw_grid: list[tuple[int, list[Any]]] = []
    headers: list[str] = []
    for row_number, row in enumerate(ws.iter_rows(values_only=True), start=1):
        row_list = list(row)
        if row_number == header_row:
            headers = _extract_headers(row_list)
        raw_grid.append((row_number, row_list))
    return raw_grid, headers


def _extract_ignore_config(
    ignore_rules: Optional[dict[str, Any]],
) -> tuple[set[int], list[dict[str, Any]]]:
    if not ignore_rules:
        return set(), []
    manual_row_set = {
        r for r in (ignore_rules.get("manual_rows") or []) if isinstance(r, int) and r >= 1
    }
    manual_row_set |= parse_row_ranges(ignore_rules.get("manual_ranges"))
    column_rules = list(ignore_rules.get("column_rules") or [])
    return manual_row_set, column_rules


def _classify_data_rows(
    raw_grid: list[tuple[int, list[Any]]],
    headers: list[str],
    header_row: int,
    horizontal_ignored_rows: dict[int, str],
    ignore_config: tuple[set[int], list[dict[str, Any]]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    manual_row_set, column_rules = ignore_config
    active_rows: list[dict[str, Any]] = []
    ignored_rows: list[dict[str, Any]] = []

    for row_number, cells in raw_grid:
        if row_number <= header_row:
            continue

        values = {
            header: (cells[idx] if idx < len(cells) else None)
            for idx, header in enumerate(headers)
        }
        serialized_values = {header: _serialize_cell(val) for header, val in values.items()}

        ignored_entry = evaluate_row_ignore_reason(
            RowIgnoreContext(
                row_number=row_number,
                cells=cells,
                values=values,
                serialized_values=serialized_values,
                horizontal_ignored_rows=horizontal_ignored_rows,
                manual_row_set=manual_row_set,
                column_rules=column_rules,
            )
        )
        if ignored_entry is not None:
            ignored_rows.append(ignored_entry)
        else:
            active_rows.append({"row_number": row_number, "values": values})

    return active_rows, ignored_rows


def read_table_rows_with_cleanup(
    path: Path,
    sheet_name: str,
    header_row: int = 1,
    merge_rules: Optional[dict[str, Any]] = None,
    ignore_rules: Optional[dict[str, Any]] = None,
) -> tuple[list[str], list[dict[str, Any]], list[dict[str, Any]]]:
    """Extract headers, active rows, and ignored rows following pipeline order:
    1. Raw rows & merged regions (row > header_row)
    2. Confirmed Merge Fill Rules
    3. Row Ignore Rules (blank, manual rows/ranges, column garbage values)
    """
    if header_row < 1:
        raise ValueError("header_row must be >= 1.")

    with _open_worksheet(path, sheet_name) as ws:
        raw_grid, headers = _read_raw_grid(ws, header_row)
        merged_regions = _extract_merged_regions(ws, header_row=header_row, headers=headers)

    # Stage 2: Apply confirmed Merge Fill Rules
    filled_grid, horizontal_ignored_rows = apply_merge_fill_rules(
        raw_grid=raw_grid,
        merged_regions=merged_regions,
        header_row=header_row,
        merge_rules=merge_rules,
    )

    # Stage 3: Apply Row Ignore Rules
    ignore_config = _extract_ignore_config(ignore_rules)
    active_rows, ignored_rows = _classify_data_rows(
        raw_grid=filled_grid,
        headers=headers,
        header_row=header_row,
        horizontal_ignored_rows=horizontal_ignored_rows,
        ignore_config=ignore_config,
    )
    return headers, active_rows, ignored_rows


def read_table_rows(
    path: Path,
    sheet_name: str,
    header_row: int = 1,
) -> tuple[list[str], list[dict[str, Any]]]:
    headers, active_rows, _ = read_table_rows_with_cleanup(
        path=path,
        sheet_name=sheet_name,
        header_row=header_row,
    )
    return headers, active_rows
