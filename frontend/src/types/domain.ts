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
