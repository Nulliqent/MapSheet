from __future__ import annotations

import datetime
import math
import re
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

FieldType = Literal["string", "number", "boolean", "date"]
CasingMode = Literal["none", "upper", "lower"]

_EXCEL_EPOCH = datetime.datetime(1899, 12, 30)

_DATE_FORMAT_TOKEN_RE = re.compile(r"YYYY|YY|MM|DD|HH|mm|ss")
_DATE_FORMAT_TOKEN_MAP = {
    "YYYY": "%Y",
    "YY": "%y",
    "MM": "%m",
    "DD": "%d",
    "HH": "%H",
    "mm": "%M",
    "ss": "%S",
}

_COMMON_DATE_FORMATS = (
    "%Y-%m-%d",
    "%Y/%m/%d",
    "%m/%d/%Y",
    "%d/%m/%Y",
    "%m-%d-%Y",
    "%d-%m-%Y",
    "%Y-%m-%d %H:%M:%S",
    "%m/%d/%Y %H:%M:%S",
    "%d/%m/%Y %H:%M:%S",
    "%b %d, %Y",
    "%B %d, %Y",
    "%d %b %Y",
    "%d %B %Y",
)

_TRUE_STRINGS = {"true", "1", "yes", "y", "on"}
_FALSE_STRINGS = {"false", "0", "no", "n", "off"}


class TargetFieldSpec(BaseModel):
    path: str
    type: FieldType = "string"
    required: bool = False
    default: Any = None


class FieldMappingRule(BaseModel):
    target_path: str
    source_columns: list[str] = Field(default_factory=list)
    separator: str = " "
    constant_value: Any = None
    use_constant: bool = False
    trim: bool = True
    casing: CasingMode = "none"
    date_format: Optional[str] = None
    default_value: Any = None


class CoercionError(ValueError):
    def __init__(self, message: str, raw_value: Any) -> None:
        super().__init__(message)
        self.raw_value = raw_value


def _normalize_date_format(fmt: str | None) -> str:
    if not fmt or not fmt.strip():
        return "%Y-%m-%d"
    cleaned = fmt.strip()
    if "%" in cleaned:
        return cleaned
    return _DATE_FORMAT_TOKEN_RE.sub(lambda m: _DATE_FORMAT_TOKEN_MAP[m.group(0)], cleaned)


def _is_missing(value: Any, trim: bool) -> bool:
    if value is None:
        return True
    if isinstance(value, str):
        return value.strip() == "" if trim else value == ""
    return False


def _extract_raw_value(rule: FieldMappingRule | None, row_values: dict[str, Any]) -> Any:
    if rule is None:
        return None
    if rule.use_constant:
        return rule.constant_value
    if not rule.source_columns:
        return None
    if len(rule.source_columns) == 1:
        return row_values.get(rule.source_columns[0])

    parts: list[str] = []
    for col in rule.source_columns:
        cell = row_values.get(col)
        if cell is None:
            continue
        if isinstance(cell, str):
            part = cell.strip() if rule.trim else cell
            if (rule.trim and part == "") or (not rule.trim and part == ""):
                continue
            parts.append(part)
        elif isinstance(cell, (datetime.datetime, datetime.date)):
            parts.append(cell.isoformat())
        else:
            parts.append(str(cell))

    if not parts:
        return None
    return rule.separator.join(parts)


def _apply_casing(text: str, casing: CasingMode) -> str:
    if casing == "upper":
        return text.upper()
    if casing == "lower":
        return text.lower()
    return text


def _coerce_string(value: Any, trim: bool, casing: CasingMode) -> str:
    if isinstance(value, (datetime.datetime, datetime.date)):
        text = value.isoformat()
    elif isinstance(value, bool):
        text = "true" if value else "false"
    else:
        text = str(value)
    if trim:
        text = text.strip()
    return _apply_casing(text, casing)


def _coerce_number(value: Any) -> int | float:
    if isinstance(value, bool):
        raise CoercionError(f"Could not coerce boolean '{value}' to number.", value)
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            raise CoercionError(f"Could not coerce '{value}' to number.", value)
        return value
    if isinstance(value, str):
        cleaned = value.strip().replace(",", "")
        if not cleaned:
            raise CoercionError("Could not coerce empty string to number.", value)
        try:
            if "." not in cleaned and "e" not in cleaned.lower():
                return int(cleaned)
            parsed = float(cleaned)
            if math.isnan(parsed) or math.isinf(parsed):
                raise CoercionError(f"Could not coerce '{value}' to number.", value)
            return parsed
        except ValueError as exc:
            raise CoercionError(f"Could not coerce '{value}' to number.", value) from exc
    raise CoercionError(f"Could not coerce '{value}' to number.", value)


def _coerce_boolean(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if value == 1:
            return True
        if value == 0:
            return False
        raise CoercionError(f"Could not coerce '{value}' to boolean.", value)
    if isinstance(value, str):
        normalized = value.strip().lower()
        if normalized in _TRUE_STRINGS:
            return True
        if normalized in _FALSE_STRINGS:
            return False
        raise CoercionError(f"Could not coerce '{value}' to boolean.", value)
    raise CoercionError(f"Could not coerce '{value}' to boolean.", value)


def _parse_date(value: Any) -> datetime.datetime:
    if isinstance(value, datetime.datetime):
        return value
    if isinstance(value, datetime.date):
        return datetime.datetime(value.year, value.month, value.day)
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if math.isnan(value) or math.isinf(value) or value < 1 or value > 2958465:
            raise CoercionError(f"Could not coerce '{value}' to date.", value)
        return _EXCEL_EPOCH + datetime.timedelta(days=float(value))
    if isinstance(value, str):
        cleaned = value.strip()
        if not cleaned:
            raise CoercionError("Could not coerce empty string to date.", value)
        iso_candidate = cleaned[:-1] + "+00:00" if cleaned.endswith("Z") else cleaned
        try:
            return datetime.datetime.fromisoformat(iso_candidate)
        except ValueError:
            pass
        for fmt in _COMMON_DATE_FORMATS:
            try:
                return datetime.datetime.strptime(cleaned, fmt)
            except ValueError:
                continue
        raise CoercionError(f"Could not coerce '{value}' to date.", value)
    raise CoercionError(f"Could not coerce '{value}' to date.", value)


def _coerce_date(value: Any, date_format: str | None, casing: CasingMode) -> str:
    dt = _parse_date(value)
    strftime_fmt = _normalize_date_format(date_format)
    formatted = dt.strftime(strftime_fmt)
    return _apply_casing(formatted, casing)


def _serialize_raw_value(value: Any) -> Any:
    if isinstance(value, (datetime.datetime, datetime.date)):
        return value.isoformat()
    if isinstance(value, (bool, int, float, str)) or value is None:
        return value
    return str(value)


def set_nested_path(target: dict[str, Any], path: str, value: Any) -> None:
    segments = [seg.strip() for seg in path.split(".")]
    cursor = target
    for segment in segments[:-1]:
        existing = cursor.get(segment)
        if not isinstance(existing, dict):
            existing = {}
            cursor[segment] = existing
        cursor = existing
    cursor[segments[-1]] = value


def transform_table_rows_detailed(
    *,
    upload_id: str,
    sheet: str,
    fields: list[TargetFieldSpec],
    mappings: list[FieldMappingRule],
    rows: list[dict[str, Any]],
    source_file: str | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Transform rows for one Source Table with per-row provenance and error metadata."""
    table_id = f"{upload_id}::{sheet}"
    resolved_source_file = source_file or upload_id
    rules_by_path = {rule.target_path: rule for rule in mappings}

    detailed_rows: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []

    for row in rows:
        row_number: int = row["row_number"]
        row_values: dict[str, Any] = row["values"]
        record: dict[str, Any] = {}
        row_valid = True
        row_errors: list[dict[str, Any]] = []

        for field in fields:
            rule = rules_by_path.get(field.path)
            trim = rule.trim if rule is not None else True
            casing: CasingMode = rule.casing if rule is not None else "none"
            date_format = rule.date_format if rule is not None else None

            raw_value = _extract_raw_value(rule, row_values)

            if _is_missing(raw_value, trim=trim):
                if rule is not None and not _is_missing(rule.default_value, trim=False):
                    raw_value = rule.default_value
                elif not _is_missing(field.default, trim=False):
                    raw_value = field.default
                else:
                    if field.required:
                        row_valid = False
                        err = {
                            "table_id": table_id,
                            "upload_id": upload_id,
                            "source_file": resolved_source_file,
                            "sheet": sheet,
                            "row_number": row_number,
                            "target_path": field.path,
                            "message": f"Required field '{field.path}' is missing.",
                            "raw_value": None,
                        }
                        row_errors.append(err)
                        errors.append(err)
                    set_nested_path(record, field.path, None)
                    continue

            try:
                if field.type == "string":
                    coerced: Any = _coerce_string(raw_value, trim=trim, casing=casing)
                elif field.type == "number":
                    coerced = _coerce_number(raw_value)
                elif field.type == "boolean":
                    coerced = _coerce_boolean(raw_value)
                elif field.type == "date":
                    coerced = _coerce_date(raw_value, date_format=date_format, casing=casing)
                else:
                    coerced = raw_value
                set_nested_path(record, field.path, coerced)
            except CoercionError as exc:
                row_valid = False
                err = {
                    "table_id": table_id,
                    "upload_id": upload_id,
                    "source_file": resolved_source_file,
                    "sheet": sheet,
                    "row_number": row_number,
                    "target_path": field.path,
                    "message": str(exc),
                    "raw_value": _serialize_raw_value(exc.raw_value),
                }
                row_errors.append(err)
                errors.append(err)
                fallback_value = (
                    rule.default_value
                    if (rule is not None and not _is_missing(rule.default_value, trim=False))
                    else (field.default if not _is_missing(field.default, trim=False) else None)
                )
                set_nested_path(record, field.path, fallback_value)

        detailed_rows.append(
            {
                "record": record,
                "is_valid": row_valid,
                "table_id": table_id,
                "upload_id": upload_id,
                "source_file": resolved_source_file,
                "sheet": sheet,
                "row_number": row_number,
                "errors": row_errors,
            }
        )

    return detailed_rows, errors


def transform_table_rows(
    *,
    upload_id: str,
    sheet: str,
    fields: list[TargetFieldSpec],
    mappings: list[FieldMappingRule],
    rows: list[dict[str, Any]],
) -> tuple[list[tuple[dict[str, Any], bool]], list[dict[str, Any]]]:
    """Transform rows for one Source Table.

    Returns:
      - list of (output_record, is_valid) tuples
      - list of error dicts for all failed field evaluations
    """
    detailed_rows, errors = transform_table_rows_detailed(
        upload_id=upload_id,
        sheet=sheet,
        fields=fields,
        mappings=mappings,
        rows=rows,
    )
    return [(item["record"], item["is_valid"]) for item in detailed_rows], errors


def build_field_error_summary(errors: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    summary: dict[str, dict[str, Any]] = {}
    for err in errors:
        path = err["target_path"]
        if path not in summary:
            summary[path] = {
                "count": 1,
                "sample_raw_value": err["raw_value"],
                "sample_message": err["message"],
            }
        else:
            summary[path]["count"] += 1
    return summary
