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
