import type { OutputScope, SelectedSourceTable } from '../types/domain';

export const ALL_SCOPE: OutputScope = 'all';

export interface OutputScopeOption {
  value: OutputScope;
  label: string;
}

export interface OutputScopeOptions {
  files: OutputScopeOption[];
  tables: OutputScopeOption[];
}

function groupByUpload(selectedTables: SelectedSourceTable[]): Map<string, SelectedSourceTable[]> {
  const groups = new Map<string, SelectedSourceTable[]>();
  for (const table of selectedTables) {
    const group = groups.get(table.upload_id);
    if (group) group.push(table);
    else groups.set(table.upload_id, [table]);
  }
  return groups;
}

export function buildOutputScopeOptions(selectedTables: SelectedSourceTable[]): OutputScopeOptions {
  const files: OutputScopeOption[] = [];
  const tables: OutputScopeOption[] = [];
  for (const [uploadId, group] of groupByUpload(selectedTables)) {
    const filename = group[0].filename;
    files.push({ value: `file:${uploadId}`, label: filename });
    if (group.length < 2) continue;
    for (const table of group) {
      tables.push({ value: `table:${table.id}`, label: `${filename} - ${table.sheet}` });
    }
  }
  return { files, tables };
}

type ParsedScope =
  | { kind: 'all' }
  | { kind: 'file'; uploadId: string }
  | { kind: 'table'; tableId: string };

export function parseScope(scope: OutputScope): ParsedScope {
  if (scope.startsWith('file:')) return { kind: 'file', uploadId: scope.slice('file:'.length) };
  if (scope.startsWith('table:')) return { kind: 'table', tableId: scope.slice('table:'.length) };
  return { kind: 'all' };
}

function scopeExists(scope: OutputScope, selectedTables: SelectedSourceTable[]): boolean {
  const parsed = parseScope(scope);
  if (parsed.kind === 'file') return selectedTables.some((t) => t.upload_id === parsed.uploadId);
  if (parsed.kind === 'table') {
    const table = selectedTables.find((t) => t.id === parsed.tableId);
    if (!table) return false;
    return selectedTables.filter((t) => t.upload_id === table.upload_id).length >= 2;
  }
  return true;
}

/** Falls back to 'all' when the scoped file/table is no longer an available option. */
export function resolveEffectiveScope(
  scope: OutputScope,
  selectedTables: SelectedSourceTable[],
): OutputScope {
  return scopeExists(scope, selectedTables) ? scope : ALL_SCOPE;
}

export function filterTablesByScope(
  selectedTables: SelectedSourceTable[],
  scope: OutputScope,
): SelectedSourceTable[] {
  const parsed = parseScope(scope);
  if (parsed.kind === 'file') return selectedTables.filter((t) => t.upload_id === parsed.uploadId);
  if (parsed.kind === 'table') return selectedTables.filter((t) => t.id === parsed.tableId);
  return selectedTables;
}

function stripXlsx(filename: string): string {
  return filename.replace(/\.xlsx$/i, '');
}

/** Human name to slugify for export filenames: schema name for 'all', else the scoped file (+ sheet). */
export function exportNameForScope(
  scope: OutputScope,
  scopedTables: SelectedSourceTable[],
  schemaName: string,
): string {
  if (scope === ALL_SCOPE || scopedTables.length === 0) return schemaName;
  const base = stripXlsx(scopedTables[0].filename);
  return parseScope(scope).kind === 'table' ? `${base} ${scopedTables[0].sheet}` : base;
}
