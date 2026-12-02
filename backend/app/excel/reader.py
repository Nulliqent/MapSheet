from __future__ import annotations

import datetime
import io
from pathlib import Path
from typing import Any

from openpyxl import load_workbook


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


def _is_blank_row(row: tuple[Any, ...]) -> bool:
    for cell in row:
        if cell is None:
            continue
        if isinstance(cell, str) and cell.strip() == "":
            continue
        return False
    return True


def _extract_headers(row: tuple[Any, ...]) -> list[str]:
    serialized = ["" if cell is None else str(cell).strip() for cell in row]
    while serialized and serialized[-1] == "":
        serialized.pop()
    return [col if col else f"Column {idx}" for idx, col in enumerate(serialized, start=1)]


def inspect_workbook_bytes(content: bytes) -> list[dict[str, Any]]:
    if not content:
        raise InvalidWorkbookError("Uploaded .xlsx file is empty.")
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


def preview_sheet(
    path: Path,
    sheet_name: str,
    header_row: int = 1,
    max_preview_rows: int = 20,
) -> dict[str, Any]:
    if header_row < 1:
        raise ValueError("header_row must be >= 1.")

    try:
        wb = load_workbook(path, read_only=True, data_only=True)
    except Exception as exc:
        raise InvalidWorkbookError("Invalid or corrupted .xlsx workbook.") from exc

    try:
        if sheet_name not in wb.sheetnames:
            raise KeyError(f"Source Table '{sheet_name}' not found.")

        ws = wb[sheet_name]
        raw_rows: list[dict[str, Any]] = []
        headers: list[str] = []
        total_data_rows = 0

        for row_number, row in enumerate(ws.iter_rows(values_only=True), start=1):
            if row_number <= max_preview_rows:
                raw_rows.append(
                    {
                        "row_number": row_number,
                        "cells": [_serialize_cell(cell) for cell in row],
                    }
                )
            if row_number == header_row:
                headers = _extract_headers(row)
            elif row_number > header_row and not _is_blank_row(row):
                total_data_rows += 1

        return {
            "sheet": sheet_name,
            "header_row": header_row,
            "headers": headers,
            "raw_rows": raw_rows,
            "total_rows": total_data_rows,
        }
    finally:
        wb.close()


def read_table_rows(
    path: Path,
    sheet_name: str,
    header_row: int = 1,
) -> tuple[list[str], list[dict[str, Any]]]:
    if header_row < 1:
        raise ValueError("header_row must be >= 1.")

    try:
        wb = load_workbook(path, read_only=True, data_only=True)
    except Exception as exc:
        raise InvalidWorkbookError("Invalid or corrupted .xlsx workbook.") from exc

    try:
        if sheet_name not in wb.sheetnames:
            raise KeyError(f"Source Table '{sheet_name}' not found.")

        ws = wb[sheet_name]
        headers: list[str] = []
        rows: list[dict[str, Any]] = []

        for row_number, row in enumerate(ws.iter_rows(values_only=True), start=1):
            if row_number == header_row:
                headers = _extract_headers(row)
            elif row_number > header_row and not _is_blank_row(row):
                values: dict[str, Any] = {}
                for idx, header in enumerate(headers):
                    values[header] = row[idx] if idx < len(row) else None
                rows.append({"row_number": row_number, "values": values})

        return headers, rows
    finally:
        wb.close()
