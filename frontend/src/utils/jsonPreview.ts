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

function isDigitCode(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isWordCode(code: number): boolean {
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) ||
    code === 95
  );
}

function isWhitespaceCode(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 11 || code === 12;
}

function scanStringEnd(text: string, start: number, limit: number): number {
  let i = start + 1;
  while (i < limit) {
    const code = text.charCodeAt(i);
    if (code === 92) {
      i += 2;
      continue;
    }
    if (code === 34) {
      return i + 1;
    }
    i += 1;
  }
  return -1;
}

function skipWhitespaceCodes(text: string, start: number, limit: number): number {
  let i = start;
  while (i < limit && isWhitespaceCode(text.charCodeAt(i))) {
    i += 1;
  }
  return i;
}

function scanDigitRun(text: string, start: number, limit: number): number {
  let i = start;
  while (i < limit && isDigitCode(text.charCodeAt(i))) {
    i += 1;
  }
  return i;
}

function scanExponentEnd(text: string, start: number, limit: number): number {
  const marker = start < limit ? text.charCodeAt(start) : -1;
  if (marker !== 101 && marker !== 69) return start;
  let exp = start + 1;
  if (exp < limit && (text.charCodeAt(exp) === 43 || text.charCodeAt(exp) === 45)) {
    exp += 1;
  }
  if (exp >= limit || !isDigitCode(text.charCodeAt(exp))) return start;
  return scanDigitRun(text, exp + 1, limit);
}

function scanNumberEnd(text: string, start: number, limit: number): number {
  const digitsStart = text.charCodeAt(start) === 45 ? start + 1 : start;
  if (digitsStart >= limit || !isDigitCode(text.charCodeAt(digitsStart))) {
    return -1;
  }
  let i = scanDigitRun(text, digitsStart, limit);
  if (i < limit && text.charCodeAt(i) === 46) {
    i = scanDigitRun(text, i + 1, limit);
  }
  return scanExponentEnd(text, i, limit);
}

const KEYWORD_TOKENS: readonly { word: string; type: 'boolean' | 'null' }[] = [
  { word: 'true', type: 'boolean' },
  { word: 'false', type: 'boolean' },
  { word: 'null', type: 'null' },
];

function matchKeywordToken(
  text: string,
  start: number,
  limit: number,
): { type: 'boolean' | 'null'; end: number } | null {
  if (start > 0 && isWordCode(text.charCodeAt(start - 1))) {
    return null;
  }
  for (const { word, type } of KEYWORD_TOKENS) {
    const end = start + word.length;
    if (end <= limit && text.startsWith(word, start)) {
      if (end === limit || !isWordCode(text.charCodeAt(end))) {
        return { type, end };
      }
    }
  }
  return null;
}

interface TokenScanState {
  tokens: JsonToken[];
  punctStart: number;
  maxTokens: number;
}

function flushPunctToken(text: string, upTo: number, state: TokenScanState): boolean {
  if (state.punctStart === -1 || upTo <= state.punctStart) {
    state.punctStart = -1;
    return state.tokens.length >= state.maxTokens;
  }
  state.tokens.push({
    type: 'punct',
    text: text.slice(state.punctStart, upTo),
    offset: state.punctStart,
  });
  state.punctStart = -1;
  return state.tokens.length >= state.maxTokens;
}

function consumeQuotedToken(
  text: string,
  start: number,
  limit: number,
  state: TokenScanState,
): number {
  if (flushPunctToken(text, start, state)) return limit;
  const strEnd = scanStringEnd(text, start, limit);
  if (strEnd === -1) {
    state.tokens.push({ type: 'string', text: text.slice(start, limit), offset: start });
    return limit;
  }
  const afterWs = skipWhitespaceCodes(text, strEnd, limit);
  if (afterWs < limit && text.charCodeAt(afterWs) === 58) {
    state.tokens.push({ type: 'key', text: text.slice(start, strEnd), offset: start });
    if (state.tokens.length < state.maxTokens) {
      state.tokens.push({
        type: 'punct',
        text: text.slice(strEnd, afterWs + 1),
        offset: strEnd,
      });
    }
    return afterWs + 1;
  }
  state.tokens.push({ type: 'string', text: text.slice(start, strEnd), offset: start });
  if (afterWs > strEnd && state.tokens.length < state.maxTokens) {
    state.punctStart = strEnd;
  }
  return afterWs;
}

/** Returns the next index, `limit` when scanning must stop, or null when no literal/number starts at `i`. */
function tryConsumeLiteralOrNumber(
  text: string,
  i: number,
  limit: number,
  state: TokenScanState,
): number | null {
  const code = text.charCodeAt(i);
  const kw =
    code === 116 || code === 102 || code === 110 ? matchKeywordToken(text, i, limit) : null;
  if (kw) {
    if (flushPunctToken(text, i, state)) return limit;
    state.tokens.push({ type: kw.type, text: text.slice(i, kw.end), offset: i });
    return kw.end;
  }
  const numEnd = code === 45 || isDigitCode(code) ? scanNumberEnd(text, i, limit) : -1;
  if (numEnd === -1) return null;
  if (flushPunctToken(text, i, state)) return limit;
  state.tokens.push({ type: 'number', text: text.slice(i, numEnd), offset: i });
  return numEnd;
}

export function tokenizeJson(
  jsonText: string,
  maxTokens = Number.POSITIVE_INFINITY,
  maxChars = MAX_JSON_PREVIEW_CHARS,
): JsonToken[] {
  if (maxTokens <= 0 || maxChars <= 0 || jsonText.length === 0) {
    return [];
  }
  const text = jsonText.length > maxChars ? sliceUtf16Safe(jsonText, maxChars) : jsonText;
  const limit = text.length;
  const state: TokenScanState = { tokens: [], punctStart: -1, maxTokens };
  let i = 0;

  while (i < limit && state.tokens.length < maxTokens) {
    if (text.charCodeAt(i) === 34) {
      i = consumeQuotedToken(text, i, limit, state);
      continue;
    }
    const next = tryConsumeLiteralOrNumber(text, i, limit, state);
    if (next !== null) {
      i = next;
      continue;
    }
    if (state.punctStart === -1) state.punctStart = i;
    i += 1;
  }

  if (state.tokens.length < maxTokens) {
    flushPunctToken(text, limit, state);
  }
  return state.tokens;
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
  const tokens = tokenizeJson(previewText, maxTokens + 1, maxChars);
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
