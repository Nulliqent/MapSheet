from __future__ import annotations

import re
from typing import Any

ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$")


UNSAFE_PATH_SEGMENTS: frozenset[str] = frozenset({"__proto__", "constructor", "prototype"})
MAX_FIELD_PATH_DEPTH = 64
MAX_FIELD_PATH_LENGTH = 512
MAX_INFERRED_FIELDS = 2000


def validate_path_bounds(path: str) -> None:
    """Raise ValueError when a dot path exceeds depth or length bounds."""
    if len(path) > MAX_FIELD_PATH_LENGTH:
        raise ValueError(f"Field path exceeds {MAX_FIELD_PATH_LENGTH} characters.")
    if path.count(".") + 1 > MAX_FIELD_PATH_DEPTH:
        raise ValueError(f"Field path exceeds depth {MAX_FIELD_PATH_DEPTH}.")


def _infer_scalar_type(value: Any) -> str:
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, (int, float)):
        return "number"
    if isinstance(value, str) and ISO_DATE_RE.match(value.strip()):
        return "date"
    return "string"


def _validate_sample_key(raw_key: Any) -> str:
    key_text = str(raw_key).strip()
    segments = [seg.strip() for seg in key_text.split(".")]
    if not key_text or any(not seg for seg in segments):
        raise ValueError("Sample JSON keys must be non-empty.")
    if any(seg in UNSAFE_PATH_SEGMENTS for seg in segments):
        raise ValueError("Sample JSON contains an unsafe field path segment.")
    return key_text


def _walk_sample_object(
    obj: dict[str, Any],
    prefix: str,
    fields: list[dict[str, Any]],
) -> None:
    for key, value in obj.items():
        clean_key = _validate_sample_key(key)
        path = f"{prefix}.{clean_key}" if prefix else clean_key
        validate_path_bounds(path)
        if isinstance(value, dict) and value:
            _walk_sample_object(value, path, fields)
        else:
            if len(fields) >= MAX_INFERRED_FIELDS:
                raise ValueError(f"Sample JSON exceeds {MAX_INFERRED_FIELDS} fields.")
            is_null = value is None
            fields.append(
                {
                    "path": path,
                    "type": "string" if is_null else _infer_scalar_type(value),
                    "required": not is_null,
                    "default": None,
                }
            )


def infer_fields_from_sample(sample: Any) -> list[dict[str, Any]]:
    """Infer Target Schema field definitions from a sample JSON object or array of objects."""
    target = sample
    if isinstance(target, list):
        if not target or not isinstance(target[0], dict):
            raise ValueError("Sample JSON array must contain at least one JSON object.")
        target = target[0]

    if not isinstance(target, dict) or not target:
        raise ValueError("Sample JSON must be a non-empty JSON object or array of objects.")

    fields: list[dict[str, Any]] = []
    _walk_sample_object(target, "", fields)
    return fields
