from __future__ import annotations

import re
from typing import Any

ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$")


def _infer_scalar_type(value: Any) -> str:
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, (int, float)):
        return "number"
    if isinstance(value, str) and ISO_DATE_RE.match(value.strip()):
        return "date"
    return "string"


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

    def walk(obj: dict[str, Any], prefix: str = "") -> None:
        for key, value in obj.items():
            path = f"{prefix}.{key}" if prefix else str(key)
            if isinstance(value, dict) and value:
                walk(value, path)
            else:
                is_null = value is None
                fields.append(
                    {
                        "path": path,
                        "type": "string" if is_null else _infer_scalar_type(value),
                        "required": not is_null,
                        "default": None,
                    }
                )

    walk(target)
    return fields
