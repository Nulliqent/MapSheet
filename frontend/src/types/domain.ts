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

export type WorkspaceTool = 'excel-to-json' | 'json-compare';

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

export type MergeDirection = 'vertical' | 'horizontal' | 'block';

export type MergeAction = 'unconfirmed' | 'fill' | 'keep_blank' | 'ignore_row';

export interface MergedRegion {
  id: string;
  min_row: number;
  max_row: number;
  min_col: number;
  max_col: number;
  direction: MergeDirection;
  anchor_value: unknown;
  column_header: string | null;
}

export interface MergeFillRules {
  default_vertical: 'unconfirmed' | 'fill' | 'keep_blank';
  default_horizontal: 'unconfirmed' | 'fill' | 'keep_blank' | 'ignore_row';
  column_overrides: Record<string, 'fill' | 'keep_blank' | 'ignore_row'>;
  region_overrides: Record<string, 'fill' | 'keep_blank' | 'ignore_row'>;
}

export interface ColumnGarbageRule {
  column: string;
  value: string;
  match_empty: boolean;
}

export interface RowIgnoreRules {
  manual_rows: number[];
  manual_ranges: string;
  column_rules: ColumnGarbageRule[];
}

export type IgnoredReasonType = 'manual' | 'column_rule' | 'blank' | 'horizontal_merge';

export interface IgnoredRowInfo {
  table_id: string;
  upload_id: string;
  source_file: string;
  sheet: string;
  row_number: number;
  reason_type: IgnoredReasonType;
  reason_label: string;
  rule_column?: string | null;
  rule_value?: string | null;
  raw_values: Record<string, unknown>;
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
  total_sheet_rows?: number;
  page?: number;
  page_size?: number;
  merged_regions?: MergedRegion[];
}

export interface SelectedSourceTable {
  id: string;
  upload_id: string;
  filename: string;
  sheet: string;
  header_row: number;
  headers: string[];
  total_rows: number;
  merged_regions?: MergedRegion[];
  merge_rules?: MergeFillRules;
  ignore_rules?: RowIgnoreRules;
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
  source_file?: string | null;
  sheet: string;
  row_number: number;
  target_path: string;
  message: string;
  raw_value: unknown;
}

export interface PreviewRowMeta {
  table_id: string;
  upload_id: string;
  source_file: string;
  sheet: string;
  row_number: number;
  is_valid: boolean;
  errors: TransformError[];
}

export interface FieldErrorSummary {
  count: number;
  sample_raw_value: unknown;
  sample_message: string;
}

export interface TableTransformInput {
  upload_id: string;
  source_file?: string;
  sheet: string;
  header_row: number;
  mappings: FieldMappingRule[];
  merge_rules?: MergeFillRules;
  ignore_rules?: RowIgnoreRules;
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
  row_meta?: PreviewRowMeta[];
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  ignored_count?: number;
  ignored_rows?: IgnoredRowInfo[];
  filtered_total?: number;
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
  column_ignore_rules?: ColumnGarbageRule[];
  merge_rules?: MergeFillRules | null;
  created_at: string;
  updated_at: string;
}

export interface MappingProfileWrite {
  name: string;
  schema_id: string;
  source_headers: string[];
  mappings: FieldMappingRule[];
  column_ignore_rules?: ColumnGarbageRule[];
  merge_rules?: MergeFillRules | null;
}

export interface ProfileMatchResult {
  profile: MappingProfile;
  score: number;
  overlap_percent: number;
  missing_columns: string[];
  new_columns: string[];
}

export type PreviewViewMode = 'all' | 'errors' | 'ignored';

export type OutputScope = 'all' | `file:${string}` | `table:${string}`;

export type ExportMode = 'skip_invalid' | 'fallback';

export type ExportAction = 'download' | 'copy' | 'compare';

export type SendToCompareTarget = 'auto' | 'baseline' | 'comparison';

export interface Step4PreviewSettings {
  page: number;
  viewMode: PreviewViewMode;
  scope: OutputScope;
  exportMode: ExportMode;
  pretty: boolean;
}

export interface TransformExportRequest {
  schema_id?: string;
  fields?: TargetField[];
  tables: TableTransformInput[];
  mode: ExportMode;
  pretty: boolean;
}

export interface TransformExportResult {
  jsonText: string;
  totalRecords: number;
  skippedRows: number;
  ignoredRows?: number;
}
