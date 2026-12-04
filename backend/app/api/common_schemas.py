from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from backend.app.mapping.infer import UNSAFE_PATH_SEGMENTS, validate_path_bounds

FieldType = Literal["string", "number", "boolean", "date"]


class TargetFieldDTO(BaseModel):
    path: str = Field(..., min_length=1)
    type: FieldType = "string"
    required: bool = False
    default: Any = None

    @field_validator("path")
    @classmethod
    def validate_path(cls, value: str) -> str:
        cleaned = value.strip()
        segments = [seg.strip() for seg in cleaned.split(".")]
        if not cleaned or any(not seg for seg in segments):
            raise ValueError("Field path must be a valid dot-separated path.")
        if any(seg in UNSAFE_PATH_SEGMENTS for seg in segments):
            raise ValueError("Field path contains an unsafe segment.")
        validate_path_bounds(cleaned)
        return cleaned
