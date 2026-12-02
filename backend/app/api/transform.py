from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from backend.app.api.schemas import TargetFieldDTO
from backend.app.excel.reader import InvalidWorkbookError, read_table_rows
from backend.app.mapping.engine import (
    FieldMappingRule,
    TargetFieldSpec,
    build_field_error_summary,
    transform_table_rows,
)


class TableTransformInputDTO(BaseModel):
    upload_id: str = Field(..., min_length=1)
    sheet: str = Field(..., min_length=1)
    header_row: int = Field(default=1, ge=1)
    mappings: list[FieldMappingRule] = Field(default_factory=list)


class TransformPreviewRequestDTO(BaseModel):
    schema_id: Optional[str] = None
    fields: Optional[list[TargetFieldDTO]] = None
    tables: list[TableTransformInputDTO] = Field(default_factory=list)
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=25, ge=1, le=500)
    only_errors: bool = False


class TransformErrorDTO(BaseModel):
    table_id: str
    upload_id: str
    sheet: str
    row_number: int
    target_path: str
    message: str
    raw_value: Any = None


class FieldErrorSummaryDTO(BaseModel):
    count: int
    sample_raw_value: Any = None
    sample_message: str


class TransformPreviewResponseDTO(BaseModel):
    records: list[dict[str, Any]]
    total_rows: int
    valid_rows: int
    invalid_rows: int
    page: int
    page_size: int
    errors: list[TransformErrorDTO]
    field_error_summary: dict[str, FieldErrorSummaryDTO]


router = APIRouter(prefix="/api/transform", tags=["transform"])


def _resolve_target_fields(payload: TransformPreviewRequestDTO, request: Request) -> list[TargetFieldSpec]:
    if payload.fields is not None:
        return [TargetFieldSpec(**f.model_dump()) for f in payload.fields]
    if payload.schema_id:
        schema = request.app.state.schema_repo.get_schema(payload.schema_id)
        if not schema:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Target Schema not found.",
            )
        return [TargetFieldSpec(**f) for f in schema["fields"]]
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="Either schema_id or fields must be provided.",
    )


@router.post("/preview", response_model=TransformPreviewResponseDTO)
def preview_transform(payload: TransformPreviewRequestDTO, request: Request) -> dict[str, Any]:
    target_fields = _resolve_target_fields(payload, request)
    upload_store = request.app.state.upload_store

    combined_results: list[tuple[dict[str, Any], bool]] = []
    combined_errors: list[dict[str, Any]] = []

    for table in payload.tables:
        path = upload_store.get_path(table.upload_id)
        if path is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Source File '{table.upload_id}' not found or expired.",
            )
        try:
            _, rows = read_table_rows(path, sheet_name=table.sheet, header_row=table.header_row)
        except KeyError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=str(exc),
            ) from exc
        except (InvalidWorkbookError, ValueError) as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            ) from exc

        table_results, table_errors = transform_table_rows(
            upload_id=table.upload_id,
            sheet=table.sheet,
            fields=target_fields,
            mappings=table.mappings,
            rows=rows,
        )
        combined_results.extend(table_results)
        combined_errors.extend(table_errors)

    total_rows = len(combined_results)
    valid_rows = sum(1 for _, is_valid in combined_results if is_valid)
    invalid_rows = total_rows - valid_rows

    filtered_records = [
        record for record, is_valid in combined_results if (not payload.only_errors or not is_valid)
    ]

    start = (payload.page - 1) * payload.page_size
    end = start + payload.page_size
    paged_records = filtered_records[start:end]

    return {
        "records": paged_records,
        "total_rows": total_rows,
        "valid_rows": valid_rows,
        "invalid_rows": invalid_rows,
        "page": payload.page,
        "page_size": payload.page_size,
        "errors": combined_errors,
        "field_error_summary": build_field_error_summary(combined_errors),
    }
