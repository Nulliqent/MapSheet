import type {
  ColumnGarbageRule,
  FieldMappingRule,
  MergeFillRules,
  SelectedSourceTable,
} from '../types/domain';
import { isPlainObject } from './jsonCompareSort';
import { sanitizeMergeOverrides } from './tableCleanup';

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

interface RawImportedProfile {
  name?: unknown;
  source_headers?: unknown;
  mappings?: unknown;
  column_ignore_rules?: unknown;
  merge_rules?: unknown;
}

export function parseImportedProfileJson(
  text: string,
  fallbackFilename: string,
  schemaId: string,
): ProfileExportPayload {
  const parsed = JSON.parse(text) as RawImportedProfile;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.name !== 'string' ||
    !Array.isArray(parsed.source_headers) ||
    !Array.isArray(parsed.mappings)
  ) {
    throw new Error('Invalid Mapping Profile JSON: expected name, source_headers, and mappings.');
  }
  let mergeRules: MergeFillRules | null = null;
  if (isPlainObject(parsed.merge_rules)) {
    const rawRules = parsed.merge_rules as unknown as Partial<MergeFillRules>;
    mergeRules = {
      default_vertical: rawRules.default_vertical ?? 'unconfirmed',
      default_horizontal: rawRules.default_horizontal ?? 'unconfirmed',
      column_overrides: sanitizeMergeOverrides(rawRules.column_overrides),
      region_overrides: sanitizeMergeOverrides(rawRules.region_overrides),
    };
  }
  return {
    name: parsed.name.trim() || fallbackFilename.replace(/\.json$/i, ''),
    schema_id: schemaId,
    source_headers: parsed.source_headers.map(String),
    mappings: parsed.mappings as FieldMappingRule[],
    column_ignore_rules: Array.isArray(parsed.column_ignore_rules)
      ? (parsed.column_ignore_rules as ColumnGarbageRule[])
      : [],
    merge_rules: mergeRules,
  };
}
