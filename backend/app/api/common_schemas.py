from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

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
        if not cleaned or any(not seg.strip() for seg in cleaned.split(".")):
            raise ValueError("Field path must be a valid dot-separated path.")
        return cleaned
