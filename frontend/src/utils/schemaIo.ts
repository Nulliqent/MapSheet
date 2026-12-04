import type { FieldType, TargetField, TargetSchema, TargetSchemaWrite } from '../types/domain';
import { MAX_JSON_FILE_BYTES } from './jsonCompare';
import { isPlainObject, isUnsafePathSegment } from './jsonCompareSort';

export const MAX_FIELD_PATH_DEPTH = 64;
export const MAX_FIELD_PATH_LENGTH = 512;
export const MAX_INFERRED_FIELDS = 2000;

export const FIELD_TYPES: FieldType[] = ['string', 'number', 'boolean', 'date'];

/** True when a dot path is empty, unsafe, or exceeds depth/length bounds. */
export function isInvalidFieldPath(path: string): boolean {
  const trimmed = path.trim();
  if (!trimmed || trimmed.length > MAX_FIELD_PATH_LENGTH) return true;
  const segments = trimmed.split('.').map((s) => s.trim());
  if (segments.length > MAX_FIELD_PATH_DEPTH) return true;
  return segments.some((s) => !s || isUnsafePathSegment(s));
}

export function parseDefaultValue(raw: string, type: FieldType): string | number | boolean | null {
  if (raw === '') return null;
  if (type === 'number') {
    const n = Number(raw);
    return Number.isNaN(n) ? raw : n;
  }
  if (type === 'boolean') {
    if (raw.toLowerCase() === 'true') return true;
    if (raw.toLowerCase() === 'false') return false;
  }
  return raw;
}

function readDefault(rawDefault: unknown): TargetField['default'] {
  return rawDefault === null ||
    typeof rawDefault === 'string' ||
    typeof rawDefault === 'number' ||
    typeof rawDefault === 'boolean'
    ? rawDefault
    : null;
}

export function parseImportedSchemaField(raw: unknown): TargetField {
  if (!isPlainObject(raw) || typeof raw.path !== 'string') {
    throw new Error('Imported schema contains an invalid field definition.');
  }
  if (isInvalidFieldPath(raw.path)) {
    throw new Error(`Imported schema contains an invalid or unsafe field path: "${raw.path}".`);
  }
  return {
    path: raw.path.trim(),
    type:
      typeof raw.type === 'string' && FIELD_TYPES.includes(raw.type as FieldType)
        ? (raw.type as FieldType)
        : 'string',
    required: Boolean(raw.required),
    default: readDefault(raw.default),
  };
}

function parseJsonText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      throw new Error('Imported Target Schema JSON exceeds parser nesting depth limit.');
    }
    throw new Error('Could not read imported file. Ensure it is valid JSON.');
  }
}

export interface EditorField extends TargetField {
  rowId: string;
}

let editorRowCounter = 0;

export function nextEditorRowId(): string {
  editorRowCounter += 1;
  return `row-${editorRowCounter}`;
}

export function toEditorField(field: TargetField): EditorField {
  return { ...field, rowId: nextEditorRowId() };
}

export function createEmptyEditorField(): EditorField {
  return toEditorField({ path: '', type: 'string', required: false, default: null });
}

export function toEditorFields(fields: TargetField[]): EditorField[] {
  return fields.length > 0 ? fields.map(toEditorField) : [createEmptyEditorField()];
}

/** Strips the UI-only rowId so it never reaches TargetSchemaWrite. */
export function stripRowIds(fields: EditorField[]): TargetField[] {
  return fields.map(({ path, type, required, default: defaultValue }) => ({
    path: path.trim(),
    type,
    required,
    default: defaultValue,
  }));
}

export function applyFieldPatch<T extends TargetField>(item: T, patch: Partial<TargetField>): T {
  const next: T = { ...item, ...patch };
  if (patch.type && patch.type !== item.type && item.default !== null) {
    next.default = parseDefaultValue(String(item.default), patch.type);
  }
  return next;
}

export function buildSchemaExportPayload(
  name: string,
  fields: EditorField[],
): { payload: { name: string; fields: TargetField[] }; filename: string } {
  const exportName = name.trim() || 'target-schema';
  const payload = {
    name: exportName,
    fields: stripRowIds(fields).filter((f) => f.path.length > 0),
  };
  const slug = exportName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return { payload, filename: `${slug}.schema.json` };
}

export function readFileText(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
    reader.readAsText(file);
  });
}

export function parseImportedSchemaJson(
  text: string,
  filename: string,
): { name: string; fields: TargetField[] } {
  if (text.length > MAX_JSON_FILE_BYTES) {
    throw new Error('Imported Target Schema JSON exceeds the 20 MB maximum size limit.');
  }
  const parsed = parseJsonText(text);
  if (!isPlainObject(parsed) || !Array.isArray(parsed.fields) || parsed.fields.length === 0) {
    throw new Error('Imported JSON must contain a non-empty "fields" array.');
  }
  if (parsed.fields.length > MAX_INFERRED_FIELDS) {
    throw new Error(`Imported Target Schema exceeds ${MAX_INFERRED_FIELDS} fields.`);
  }
  const rawName = typeof parsed.name === 'string' ? parsed.name.trim() : '';
  return {
    name: rawName || filename.replace(/\.json$/i, ''),
    fields: parsed.fields.map(parseImportedSchemaField),
  };
}

export function validateSchemaWriteInput(
  name: string,
  fields: EditorField[],
): { payload: TargetSchemaWrite; error: null } | { payload: null; error: string } {
  const trimmedName = name.trim();
  if (!trimmedName) {
    return { payload: null, error: 'Enter a Target Schema name before saving.' };
  }
  const cleanedFields = stripRowIds(fields).filter((f) => f.path.length > 0);
  if (cleanedFields.length === 0) {
    return { payload: null, error: 'Add at least one target field path.' };
  }
  return { payload: { name: trimmedName, fields: cleanedFields }, error: null };
}

export function parseSampleJsonInput(
  sampleJson: string,
): { value: unknown; error: null } | { value: null; error: string } {
  if (sampleJson.length > MAX_JSON_FILE_BYTES) {
    return { value: null, error: 'Sample JSON exceeds the 20 MB maximum size limit.' };
  }
  try {
    return { value: JSON.parse(sampleJson), error: null };
  } catch (err: unknown) {
    return {
      value: null,
      error:
        err instanceof RangeError
          ? 'Sample JSON exceeds parser nesting depth limit.'
          : 'Sample JSON is not valid JSON. Check brackets, quotes, and commas.',
    };
  }
}

export function applyUpdatedSchema(
  schemas: TargetSchema[],
  updated: TargetSchema,
): TargetSchema[] {
  return schemas.map((s) => (s.id === updated.id ? updated : s));
}

export function removeSchemaAndResolveNext(
  schemas: TargetSchema[],
  id: string,
): {
  nextSchemas: TargetSchema[];
  nextSelected: TargetSchema | null;
  nextSelectedId: string | null;
} {
  const nextSchemas = schemas.filter((s) => s.id !== id);
  const nextSelected = nextSchemas[0] ?? null;
  return {
    nextSchemas,
    nextSelected,
    nextSelectedId: nextSelected?.id ?? null,
  };
}

export function formatInferredFieldsNotice(count: number): string {
  return `Inferred ${count} field${count === 1 ? '' : 's'} from sample JSON.`;
}
