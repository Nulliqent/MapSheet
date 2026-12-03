from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class ColumnGarbageRuleDTO(BaseModel):
    column: str = Field(..., min_length=1)
    value: str = ""
    match_empty: bool = False


class RowIgnoreRulesDTO(BaseModel):
    manual_rows: list[int] = Field(default_factory=list)
    manual_ranges: str = ""
    column_rules: list[ColumnGarbageRuleDTO] = Field(default_factory=list)


class MergeFillRulesDTO(BaseModel):
    default_vertical: Literal["unconfirmed", "fill", "keep_blank"] = "unconfirmed"
    default_horizontal: Literal["unconfirmed", "fill", "keep_blank", "ignore_row"] = "unconfirmed"
    column_overrides: dict[str, Literal["fill", "keep_blank", "ignore_row"]] = Field(
        default_factory=dict
    )
    region_overrides: dict[str, Literal["fill", "keep_blank", "ignore_row"]] = Field(
        default_factory=dict
    )
