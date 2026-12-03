from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field, field_validator

from backend.app.api.cleanup_schemas import ColumnGarbageRuleDTO, MergeFillRulesDTO
from backend.app.mapping.engine import FieldMappingRule
from backend.app.mapping.matcher import match_profiles
from backend.app.storage.profiles import ProfileRepository


class MappingProfileWriteDTO(BaseModel):
    name: str = Field(..., min_length=1)
    schema_id: str = Field(..., min_length=1)
    source_headers: list[str] = Field(default_factory=list)
    mappings: list[FieldMappingRule] = Field(default_factory=list)
    column_ignore_rules: list[ColumnGarbageRuleDTO] = Field(default_factory=list)
    merge_rules: Optional[MergeFillRulesDTO] = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Mapping Profile name cannot be empty.")
        return cleaned

    @field_validator("schema_id")
    @classmethod
    def validate_schema_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Target Schema ID cannot be empty.")
        return cleaned


class MappingProfileDTO(MappingProfileWriteDTO):
    id: str
    created_at: str
    updated_at: str


class ProfileMatchRequestDTO(BaseModel):
    schema_id: str = Field(..., min_length=1)
    source_headers: list[str] = Field(default_factory=list)


class ProfileMatchResultDTO(BaseModel):
    profile: MappingProfileDTO
    score: float
    overlap_percent: int
    missing_columns: list[str]
    new_columns: list[str]


router = APIRouter(prefix="/api/profiles", tags=["profiles"])


def _repo(request: Request) -> ProfileRepository:
    return request.app.state.profile_repo


@router.get("", response_model=list[MappingProfileDTO])
def list_profiles(
    request: Request,
    schema_id: Optional[str] = Query(default=None),
) -> list[dict[str, Any]]:
    return _repo(request).list_profiles(schema_id=schema_id)


@router.post("", response_model=MappingProfileDTO, status_code=status.HTTP_201_CREATED)
def create_profile(payload: MappingProfileWriteDTO, request: Request) -> dict[str, Any]:
    return _repo(request).create_profile(
        name=payload.name,
        schema_id=payload.schema_id,
        source_headers=payload.source_headers,
        mappings=[m.model_dump() for m in payload.mappings],
        column_ignore_rules=[r.model_dump() for r in payload.column_ignore_rules],
        merge_rules=payload.merge_rules.model_dump() if payload.merge_rules else None,
    )


@router.post("/match", response_model=list[ProfileMatchResultDTO])
def match_mapping_profiles(payload: ProfileMatchRequestDTO, request: Request) -> list[dict[str, Any]]:
    profiles = _repo(request).list_profiles(schema_id=payload.schema_id)
    return match_profiles(source_headers=payload.source_headers, profiles=profiles, min_overlap=0.6)


@router.get("/{profile_id}", response_model=MappingProfileDTO)
def get_profile(profile_id: str, request: Request) -> dict[str, Any]:
    profile = _repo(request).get_profile(profile_id)
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mapping Profile not found.")
    return profile


@router.put("/{profile_id}", response_model=MappingProfileDTO)
def update_profile(
    profile_id: str,
    payload: MappingProfileWriteDTO,
    request: Request,
) -> dict[str, Any]:
    updated = _repo(request).update_profile(
        profile_id=profile_id,
        name=payload.name,
        schema_id=payload.schema_id,
        source_headers=payload.source_headers,
        mappings=[m.model_dump() for m in payload.mappings],
        column_ignore_rules=[r.model_dump() for r in payload.column_ignore_rules],
        merge_rules=payload.merge_rules.model_dump() if payload.merge_rules else None,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mapping Profile not found.")
    return updated


@router.delete("/{profile_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_profile(profile_id: str, request: Request) -> Response:
    deleted = _repo(request).delete_profile(profile_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mapping Profile not found.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
