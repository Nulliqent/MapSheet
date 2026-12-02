export type FieldType = 'string' | 'number' | 'boolean' | 'date';

export interface TargetField {
  path: string;
  type: FieldType;
  required: boolean;
  default: string | number | boolean | null;
}

export interface TargetSchema {
  id: string;
  name: string;
  fields: TargetField[];
  created_at: string;
  updated_at: string;
}

export interface TargetSchemaWrite {
  name: string;
  fields: TargetField[];
}

export type WorkspaceStep = 1 | 2 | 3 | 4;

export type ThemeMode = 'light' | 'dark';

export interface SheetSummary {
  name: string;
  row_count: number;
}

export interface UploadedSourceFile {
  upload_id: string;
  filename: string;
  sheets: SheetSummary[];
}

export interface RawPreviewRow {
  row_number: number;
  cells: unknown[];
}

export interface SheetPreview {
  upload_id: string;
  sheet: string;
  header_row: number;
  headers: string[];
  raw_rows: RawPreviewRow[];
  total_rows: number;
}

export interface SelectedSourceTable {
  id: string;
  upload_id: string;
  filename: string;
  sheet: string;
  header_row: number;
  headers: string[];
  total_rows: number;
}

export type CasingMode = 'none' | 'upper' | 'lower';

export interface FieldMappingRule {
  target_path: string;
  source_columns: string[];
  separator: string;
  constant_value: string | number | boolean | null;
  use_constant: boolean;
  trim: boolean;
  casing: CasingMode;
  date_format: string | null;
  default_value: string | number | boolean | null;
}

export interface TransformError {
  table_id: string;
  upload_id: string;
  sheet: string;
  row_number: number;
  target_path: string;
  message: string;
  raw_value: unknown;
}

export interface FieldErrorSummary {
  count: number;
  sample_raw_value: unknown;
  sample_message: string;
}

export interface TableTransformInput {
  upload_id: string;
  sheet: string;
  header_row: number;
  mappings: FieldMappingRule[];
}

export interface TransformPreviewRequest {
  schema_id?: string;
  fields?: TargetField[];
  tables: TableTransformInput[];
  page?: number;
  page_size?: number;
  only_errors?: boolean;
}

export interface TransformPreviewResponse {
  records: Record<string, unknown>[];
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  page: number;
  page_size: number;
  errors: TransformError[];
  field_error_summary: Record<string, FieldErrorSummary>;
}

export interface MappingProfile {
  id: string;
  name: string;
  schema_id: string;
  source_headers: string[];
  mappings: FieldMappingRule[];
  created_at: string;
  updated_at: string;
}

export interface MappingProfileWrite {
  name: string;
  schema_id: string;
  source_headers: string[];
  mappings: FieldMappingRule[];
}

export interface ProfileMatchResult {
  profile: MappingProfile;
  score: number;
  overlap_percent: number;
  missing_columns: string[];
  new_columns: string[];
}
