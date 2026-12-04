import type {
  CasingMode,
  ColumnGarbageRule,
  FieldMappingRule,
  MergeFillRules,
  SelectedSourceTable,
} from '../types/domain';
import { MAX_JSON_FILE_BYTES } from './jsonCompare';
import { isPlainObject, isUnsafePathSegment } from './jsonCompareSort';
import { sanitizeMergeOverrides } from './tableCleanup';

const VALID_CASINGS = new Set<string>(['none', 'upper', 'lower']);
const VALID_DEFAULT_VERTICAL = new Set<string>(['unconfirmed', 'fill', 'keep_blank']);
const VALID_DEFAULT_HORIZONTAL = new Set<string>([
  'unconfirmed',
  'fill',
  'keep_blank',
  'ignore_row',
]);

export interface ProfileExportPayload {
  name: string;
  schema_id: string;
  source_headers: string[];
  mappings: FieldMappingRule[];
  column_ignore_rules: ColumnGarbageRule[];
  merge_rules: MergeFillRules | null;
}

export function normalizeMappingRules(rules: FieldMappingRule[]): FieldMappingRule[] {
  return rules.map((r) => ({
    ...r,
    source_columns: r.source_columns.filter((c) => c !== ''),
  }));
}

export function buildProfilePayload(
  name: string,
  schemaId: string,
  activeTable: SelectedSourceTable,
  currentRules: FieldMappingRule[],
): ProfileExportPayload {
  return {
    name,
    schema_id: schemaId,
    source_headers: activeTable.headers,
    mappings: normalizeMappingRules(currentRules),
    column_ignore_rules: activeTable.ignore_rules?.column_rules ?? [],
    merge_rules: activeTable.merge_rules ?? null,
  };
}

export function downloadProfileJson(payload: ProfileExportPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.profile.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function parseJsonObjectSafely(text: string): Record<string, unknown> {
  if (text.length > MAX_JSON_FILE_BYTES) {
    throw new Error('Mapping Profile JSON exceeds the 20 MB maximum size limit.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      throw new Error('Mapping Profile JSON exceeds parser nesting depth limit.');
    }
    throw new Error('Invalid Mapping Profile JSON syntax.');
  }
  if (!isPlainObject(parsed)) {
    throw new Error('Invalid Mapping Profile JSON: expected a JSON object.');
  }
  return parsed;
}

function hasInvalidDotPath(path: string): boolean {
  const trimmed = path.trim();
  if (!trimmed) return true;
  return trimmed.split('.').some((seg) => !seg.trim() || isUnsafePathSegment(seg.trim()));
}

function isScalarOrNull(value: unknown): value is string | number | boolean | null {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

function readOptionalRuleFields(raw: Record<string, unknown>): Omit<
  FieldMappingRule,
  'target_path' | 'source_columns'
> {
  const separator = raw.separator ?? ' ';
  const useConstant = raw.use_constant ?? false;
  const trim = raw.trim ?? true;
  const casing = raw.casing ?? 'none';
  const dateFormat = raw.date_format ?? null;
  const constantValue = raw.constant_value ?? null;
  const defaultValue = raw.default_value ?? null;

  const validBasic =
    typeof separator === 'string' &&
    typeof useConstant === 'boolean' &&
    typeof trim === 'boolean' &&
    typeof casing === 'string' &&
    VALID_CASINGS.has(casing);
  const validValues =
    (dateFormat === null || typeof dateFormat === 'string') &&
    isScalarOrNull(constantValue) &&
    isScalarOrNull(defaultValue);

  if (!validBasic || !validValues) {
    throw new Error('Invalid Mapping Profile JSON: mapping rule contains malformed fields.');
  }

  return {
    separator,
    constant_value: constantValue,
    use_constant: useConstant,
    trim,
    casing: casing as CasingMode,
    date_format: dateFormat,
    default_value: defaultValue,
  };
}

function parseMappingRuleElement(raw: unknown): FieldMappingRule {
  if (
    !isPlainObject(raw) ||
    typeof raw.target_path !== 'string' ||
    hasInvalidDotPath(raw.target_path)
  ) {
    throw new Error('Invalid Mapping Profile JSON: mapping rule has an invalid or unsafe target_path.');
  }
  if (
    !Array.isArray(raw.source_columns) ||
    raw.source_columns.some((col) => typeof col !== 'string')
  ) {
    throw new Error('Invalid Mapping Profile JSON: mapping rule source_columns must be strings.');
  }

  return {
    target_path: raw.target_path.trim(),
    source_columns: [...raw.source_columns],
    ...readOptionalRuleFields(raw),
  };
}

function parseColumnIgnoreRules(rawRules: unknown): ColumnGarbageRule[] {
  if (rawRules === undefined || rawRules === null) {
    return [];
  }
  if (!Array.isArray(rawRules)) {
    throw new Error('Invalid Mapping Profile JSON: column_ignore_rules must be an array.');
  }
  return rawRules.map((raw) => {
    if (
      !isPlainObject(raw) ||
      typeof raw.column !== 'string' ||
      raw.column.trim().length === 0 ||
      isUnsafePathSegment(raw.column.trim()) ||
      typeof raw.value !== 'string' ||
      typeof raw.match_empty !== 'boolean'
    ) {
      throw new Error('Invalid Mapping Profile JSON: invalid column_ignore_rules entry.');
    }
    return {
      column: raw.column.trim(),
      value: raw.value,
      match_empty: raw.match_empty,
    };
  });
}

function parseMergeRules(rawMerge: unknown): MergeFillRules | null {
  if (rawMerge === undefined || rawMerge === null) {
    return null;
  }
  if (!isPlainObject(rawMerge)) {
    throw new Error('Invalid Mapping Profile JSON: merge_rules must be an object.');
  }
  const rawVertical = rawMerge.default_vertical ?? 'unconfirmed';
  const rawHorizontal = rawMerge.default_horizontal ?? 'unconfirmed';
  if (typeof rawVertical !== 'string' || !VALID_DEFAULT_VERTICAL.has(rawVertical)) {
    throw new Error('Invalid Mapping Profile JSON: invalid merge_rules.default_vertical.');
  }
  if (typeof rawHorizontal !== 'string' || !VALID_DEFAULT_HORIZONTAL.has(rawHorizontal)) {
    throw new Error('Invalid Mapping Profile JSON: invalid merge_rules.default_horizontal.');
  }
  if (
    rawMerge.column_overrides !== undefined &&
    rawMerge.column_overrides !== null &&
    !isPlainObject(rawMerge.column_overrides)
  ) {
    throw new Error('Invalid Mapping Profile JSON: merge_rules.column_overrides must be an object.');
  }
  if (
    rawMerge.region_overrides !== undefined &&
    rawMerge.region_overrides !== null &&
    !isPlainObject(rawMerge.region_overrides)
  ) {
    throw new Error('Invalid Mapping Profile JSON: merge_rules.region_overrides must be an object.');
  }
  return {
    default_vertical: rawVertical as MergeFillRules['default_vertical'],
    default_horizontal: rawHorizontal as MergeFillRules['default_horizontal'],
    column_overrides: sanitizeMergeOverrides(
      rawMerge.column_overrides as MergeFillRules['column_overrides'] | undefined,
    ),
    region_overrides: sanitizeMergeOverrides(
      rawMerge.region_overrides as MergeFillRules['region_overrides'] | undefined,
    ),
  };
}

export function parseImportedProfileJson(
  text: string,
  fallbackFilename: string,
  schemaId: string,
): ProfileExportPayload {
  const parsed = parseJsonObjectSafely(text);
  if (
    typeof parsed.name !== 'string' ||
    !Array.isArray(parsed.source_headers) ||
    !Array.isArray(parsed.mappings)
  ) {
    throw new Error('Invalid Mapping Profile JSON: expected name, source_headers, and mappings.');
  }
  if (parsed.source_headers.some((header) => typeof header !== 'string')) {
    throw new Error('Invalid Mapping Profile JSON: source_headers must contain only strings.');
  }
  return {
    name: parsed.name.trim() || fallbackFilename.replace(/\.json$/i, ''),
    schema_id: schemaId,
    source_headers: [...parsed.source_headers],
    mappings: parsed.mappings.map(parseMappingRuleElement),
    column_ignore_rules: parseColumnIgnoreRules(parsed.column_ignore_rules),
    merge_rules: parseMergeRules(parsed.merge_rules),
  };
}
