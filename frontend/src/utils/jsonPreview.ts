import type {
  ExportMode,
  FieldErrorSummary,
  FieldMappingRule,
  IgnoredRowInfo,
  PreviewRowMeta,
  SelectedSourceTable,
  TableTransformInput,
  TransformPreviewResponse,
} from '../types/domain';

export function getNestedValue(record: Record<string, unknown>, path: string): unknown {
  const segments = path.split('.');
  let current: unknown = record;
  for (const segment of segments) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

export function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function slugifyFilename(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'wrangler-export';
}

export function downloadJsonFile(jsonText: string, filename: string): void {
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  try {
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    if (anchor.parentNode) {
      anchor.parentNode.removeChild(anchor);
    }
    URL.revokeObjectURL(url);
  }
}

export function toTableTransformInputs(
  selectedTables: SelectedSourceTable[],
  tableMappings: Record<string, FieldMappingRule[]>,
): TableTransformInput[] {
  return selectedTables.map((t) => ({
    upload_id: t.upload_id,
    source_file: t.filename,
    sheet: t.sheet,
    header_row: t.header_row,
    mappings: tableMappings[t.id] ?? [],
    merge_rules: t.merge_rules,
    ignore_rules: t.ignore_rules,
  }));
}

export function filterPreviewRecords(
  preview: TransformPreviewResponse | null,
  exportMode: ExportMode,
): Record<string, unknown>[] {
  const allRecords = preview?.records ?? [];
  if (exportMode !== 'skip_invalid') return allRecords;
  return allRecords.filter((_, idx) => preview?.row_meta?.[idx]?.is_valid !== false);
}

export function formatPreviewJson(
  records: Record<string, unknown>[],
  pretty: boolean,
): string {
  return pretty ? JSON.stringify(records, null, 2) : JSON.stringify(records);
}

export interface PreviewMetricsSummary {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  ignoredCount: number;
  ignoredRows: IgnoredRowInfo[];
  filteredTotal: number;
  totalPages: number;
  records: Record<string, unknown>[];
  rowMeta: PreviewRowMeta[];
  fieldErrorEntries: [string, FieldErrorSummary][];
  startIndex: number;
  endIndex: number;
}

export function summarizePreviewMetrics(
  preview: TransformPreviewResponse | null,
  page: number,
  onlyErrors: boolean,
  defaultPageSize: number,
): PreviewMetricsSummary {
  const totalRows = preview?.total_rows ?? 0;
  const validRows = preview?.valid_rows ?? 0;
  const invalidRows = preview?.invalid_rows ?? 0;
  const ignoredCount = preview?.ignored_count ?? 0;
  const ignoredRows = preview?.ignored_rows ?? [];
  const filteredTotal = preview?.filtered_total ?? (onlyErrors ? invalidRows : totalRows);
  const pageSize = preview?.page_size ?? defaultPageSize;
  const totalPages = Math.max(1, Math.ceil(filteredTotal / pageSize));
  const records = preview?.records ?? [];
  const rowMeta = preview?.row_meta ?? [];
  const fieldErrorEntries = Object.entries(preview?.field_error_summary ?? {});
  const startIndex = filteredTotal === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(filteredTotal, (page - 1) * pageSize + records.length);

  return {
    totalRows,
    validRows,
    invalidRows,
    ignoredCount,
    ignoredRows,
    filteredTotal,
    totalPages,
    records,
    rowMeta,
    fieldErrorEntries,
    startIndex,
    endIndex,
  };
}

export interface JsonToken {
  type: 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punct';
  text: string;
  offset: number;
}

const JSON_TOKEN_RE =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

export function tokenizeJson(jsonText: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let lastIndex = 0;

  for (const match of jsonText.matchAll(JSON_TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ type: 'punct', text: jsonText.slice(lastIndex, idx), offset: lastIndex });
    }
    const raw = match[0];
    if (raw.startsWith('"')) {
      if (raw.endsWith(':')) {
        tokens.push({ type: 'key', text: raw.slice(0, -1), offset: idx });
        tokens.push({ type: 'punct', text: ':', offset: idx + raw.length - 1 });
      } else {
        tokens.push({ type: 'string', text: raw, offset: idx });
      }
    } else if (raw === 'true' || raw === 'false') {
      tokens.push({ type: 'boolean', text: raw, offset: idx });
    } else if (raw === 'null') {
      tokens.push({ type: 'null', text: raw, offset: idx });
    } else {
      tokens.push({ type: 'number', text: raw, offset: idx });
    }
    lastIndex = idx + raw.length;
  }

  if (lastIndex < jsonText.length) {
    tokens.push({ type: 'punct', text: jsonText.slice(lastIndex), offset: lastIndex });
  }
  return tokens;
}

export function tokenColor(type: JsonToken['type']): string {
  switch (type) {
    case 'key':
      return 'var(--ms-primary)';
    case 'string':
      return 'var(--ms-success)';
    case 'number':
      return 'var(--ms-warning)';
    case 'boolean':
      return 'var(--ms-primary)';
    case 'null':
      return 'var(--ms-fg-muted)';
    default:
      return 'var(--ms-fg)';
  }
}
