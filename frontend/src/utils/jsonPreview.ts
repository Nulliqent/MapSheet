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
import { getValueAtPath } from './jsonCompareSort';

export const MAX_JSON_PREVIEW_CHARS = 50_000;
export const MAX_JSON_PREVIEW_TOKENS = 5_000;

export function sliceUtf16Safe(value: string, maxLen: number): string {
  if (maxLen <= 0) return '';
  if (value.length <= maxLen) return value;
  const lastCode = value.charCodeAt(maxLen - 1);
  const end = lastCode >= 0xd800 && lastCode <= 0xdbff ? maxLen - 1 : maxLen;
  return value.slice(0, end);
}

export function getNestedValue(
  record: Record<string, unknown> | undefined,
  path: string,
): unknown {
  return getValueAtPath(record, path);
}

export function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value) ?? '[unserializable]';
    } catch {
      return '[unserializable]';
    }
  }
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
  try {
    const serialized = pretty ? JSON.stringify(records, null, 2) : JSON.stringify(records);
    return serialized ?? '[]';
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      return '// JSON preview unavailable: payload exceeds browser serialization limits.';
    }
    return '// JSON preview unavailable.';
  }
}

export function buildOutputRecordKeys(
  records: Record<string, unknown>[],
  rowMeta: PreviewRowMeta[],
): string[] {
  const seenKeys = new Map<string, number>();
  return records.map((record, idx) => {
    const meta = rowMeta[idx];
    const baseKey = meta
      ? `${meta.table_id}::${meta.row_number}`
      : `record-${sliceUtf16Safe(formatCellValue(record), 200)}`;
    const occurrence = seenKeys.get(baseKey) ?? 0;
    seenKeys.set(baseKey, occurrence + 1);
    return occurrence === 0 ? baseKey : `${baseKey}::${occurrence}`;
  });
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

function pushMatchedJsonToken(
  raw: string,
  idx: number,
  tokens: JsonToken[],
  maxTokens: number,
): void {
  if (!raw.startsWith('"')) {
    const type: JsonToken['type'] =
      raw === 'true' || raw === 'false' ? 'boolean' : raw === 'null' ? 'null' : 'number';
    tokens.push({ type, text: raw, offset: idx });
    return;
  }
  if (!raw.endsWith(':')) {
    tokens.push({ type: 'string', text: raw, offset: idx });
    return;
  }
  tokens.push({ type: 'key', text: raw.slice(0, -1), offset: idx });
  if (tokens.length < maxTokens) {
    tokens.push({ type: 'punct', text: ':', offset: idx + raw.length - 1 });
  }
}

export function tokenizeJson(
  jsonText: string,
  maxTokens = Number.POSITIVE_INFINITY,
): JsonToken[] {
  const tokens: JsonToken[] = [];
  let lastIndex = 0;

  for (const match of jsonText.matchAll(JSON_TOKEN_RE)) {
    if (tokens.length >= maxTokens) break;
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ type: 'punct', text: jsonText.slice(lastIndex, idx), offset: lastIndex });
      if (tokens.length >= maxTokens) {
        lastIndex = idx;
        break;
      }
    }
    const raw = match[0];
    pushMatchedJsonToken(raw, idx, tokens, maxTokens);
    lastIndex = idx + raw.length;
  }

  if (tokens.length < maxTokens && lastIndex < jsonText.length) {
    tokens.push({ type: 'punct', text: jsonText.slice(lastIndex), offset: lastIndex });
  }
  return tokens;
}

export interface TruncatedJsonPreview {
  tokens: JsonToken[];
  truncated: boolean;
  totalChars: number;
  shownChars: number;
  totalCharsExact: boolean;
}

function sliceAtLineBoundary(fullText: string, maxChars: number): string {
  const candidate = sliceUtf16Safe(fullText, maxChars);
  const lastNewline = candidate.lastIndexOf('\n');
  if (lastNewline > Math.max(0, maxChars - 1000)) {
    return candidate.slice(0, lastNewline);
  }
  return candidate;
}

export function buildTruncatedJsonPreview(
  fullText: string,
  maxChars = MAX_JSON_PREVIEW_CHARS,
  maxTokens = MAX_JSON_PREVIEW_TOKENS,
  preTruncated = false,
): TruncatedJsonPreview {
  const truncatedByChars = preTruncated || fullText.length > maxChars;
  const previewText = fullText.length > maxChars ? sliceAtLineBoundary(fullText, maxChars) : fullText;
  const tokens = tokenizeJson(previewText, maxTokens + 1);
  const truncatedByTokens = tokens.length > maxTokens;
  const cappedTokens = truncatedByTokens ? tokens.slice(0, maxTokens) : tokens;
  const shownChars = truncatedByTokens
    ? cappedTokens.reduce((sum, tok) => sum + tok.text.length, 0)
    : previewText.length;

  return {
    tokens: cappedTokens,
    truncated: truncatedByChars || truncatedByTokens,
    totalChars: fullText.length,
    shownChars,
    totalCharsExact: !preTruncated,
  };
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
