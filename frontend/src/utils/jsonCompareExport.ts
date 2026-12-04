import type {
  ComparedRecord,
  CompareOptions,
  CompareResult,
  CompareTarget,
  DiffReportPayload,
  DiffReportRecord,
} from '../types/jsonCompare';
import {
  buildTruncatedJsonPreview,
  downloadJsonFile,
  MAX_JSON_PREVIEW_CHARS,
  MAX_JSON_PREVIEW_TOKENS,
  sliceUtf16Safe,
  slugifyFilename,
} from './jsonPreview';
import type { TruncatedJsonPreview } from './jsonPreview';
import { toErrorMessage } from './jsonCompare';
import { getSafeOwnValue, isPlainObject, MAX_JSON_DEPTH } from './jsonCompareSort';

export {
  buildTruncatedJsonPreview,
  downloadJsonFile,
  MAX_JSON_PREVIEW_CHARS,
  MAX_JSON_PREVIEW_TOKENS,
};
export type { TruncatedJsonPreview };

const MAX_FILENAME_SEGMENT_CHARS = 80;
export const DIFF_PAGE_SIZE = 50;

export interface DiffPaginationSlice {
  page: number;
  totalPages: number;
  totalRows: number;
  startRow: number;
  endRow: number;
  pagedRecords: ComparedRecord[];
}

export function paginateDiffRecords(
  records: ComparedRecord[],
  requestedPage: number,
  pageSize = DIFF_PAGE_SIZE,
): DiffPaginationSlice {
  const totalRows = records.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const startIndex = (page - 1) * pageSize;
  const pagedRecords = records.slice(startIndex, startIndex + pageSize);
  const startRow = totalRows === 0 ? 0 : startIndex + 1;
  const endRow = totalRows === 0 ? 0 : startIndex + pagedRecords.length;
  return { page, totalPages, totalRows, startRow, endRow, pagedRecords };
}

export function serializeSortedPayload(payload: unknown): string {
  try {
    const text = JSON.stringify(payload, null, 2);
    if (text === undefined) {
      throw new Error('Unable to serialize Sorted JSON payload.');
    }
    return text;
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      throw new Error('Sorted JSON payload exceeds browser serialization limits.');
    }
    throw err;
  }
}

export interface SerializedPreviewResult {
  text: string;
  truncated: boolean;
  error: string | null;
}

interface PreviewPrintState {
  chunks: string[];
  length: number;
  maxChars: number;
  charLimitHit: boolean;
  depthCapped: boolean;
}

function isJsonOmittedValue(value: unknown): boolean {
  return value === undefined || typeof value === 'function' || typeof value === 'symbol';
}

function pushPreviewChunk(state: PreviewPrintState, chunk: string): boolean {
  if (state.charLimitHit) return true;
  const remaining = state.maxChars + 1 - state.length;
  if (chunk.length >= remaining) {
    state.chunks.push(chunk.length > remaining ? sliceUtf16Safe(chunk, remaining) : chunk);
    state.length += remaining;
    state.charLimitHit = true;
    return true;
  }
  state.chunks.push(chunk);
  state.length += chunk.length;
  return false;
}

function appendPrettyString(value: string, state: PreviewPrintState): void {
  const remaining = Math.max(0, state.maxChars + 1 - state.length);
  if (value.length > remaining) {
    const sliced = sliceUtf16Safe(value, remaining);
    pushPreviewChunk(state, JSON.stringify(sliced) ?? '""');
    state.charLimitHit = true;
    return;
  }
  pushPreviewChunk(state, JSON.stringify(value) ?? '""');
}

function appendPrettyPrimitive(value: unknown, state: PreviewPrintState): boolean {
  if (value === null) {
    pushPreviewChunk(state, 'null');
    return true;
  }
  if (typeof value === 'boolean') {
    pushPreviewChunk(state, value ? 'true' : 'false');
    return true;
  }
  if (typeof value === 'number') {
    pushPreviewChunk(state, JSON.stringify(value) ?? 'null');
    return true;
  }
  if (typeof value === 'string') {
    appendPrettyString(value, state);
    return true;
  }
  return false;
}

function appendPrettyArray(arr: unknown[], depth: number, state: PreviewPrintState): void {
  if (arr.length === 0) {
    pushPreviewChunk(state, '[]');
    return;
  }
  if (pushPreviewChunk(state, '[\n')) return;
  const innerIndent = '  '.repeat(depth + 1);
  const outerIndent = '  '.repeat(depth);
  for (let i = 0; i < arr.length; i += 1) {
    if (i > 0 && pushPreviewChunk(state, ',\n')) return;
    if (pushPreviewChunk(state, innerIndent)) return;
    const item = isJsonOmittedValue(arr[i]) ? null : arr[i];
    appendPrettyValue(item, depth + 1, state);
    if (state.charLimitHit) return;
  }
  pushPreviewChunk(state, `\n${outerIndent}]`);
}

function appendPrettyObjectEntry(
  key: string,
  val: unknown,
  depth: number,
  innerIndent: string,
  wroteAny: boolean,
  state: PreviewPrintState,
): boolean {
  const prefix = wroteAny ? `,\n${innerIndent}` : `{\n${innerIndent}`;
  if (pushPreviewChunk(state, prefix)) return false;
  appendPrettyString(key, state);
  if (state.charLimitHit || pushPreviewChunk(state, ': ')) return false;
  appendPrettyValue(val, depth + 1, state);
  return !state.charLimitHit;
}

function appendPrettyObject(
  obj: Record<string, unknown>,
  depth: number,
  state: PreviewPrintState,
): void {
  const innerIndent = '  '.repeat(depth + 1);
  const outerIndent = '  '.repeat(depth);
  let wroteAny = false;
  for (const key of Object.keys(obj)) {
    const val = getSafeOwnValue(obj, key);
    if (isJsonOmittedValue(val)) continue;
    const ok = appendPrettyObjectEntry(key, val, depth, innerIndent, wroteAny, state);
    wroteAny = true;
    if (!ok) return;
  }
  if (!wroteAny) {
    pushPreviewChunk(state, '{}');
    return;
  }
  pushPreviewChunk(state, `\n${outerIndent}}`);
}

function appendPrettyValue(value: unknown, depth: number, state: PreviewPrintState): void {
  if (state.charLimitHit || appendPrettyPrimitive(value, state)) return;
  if (depth > MAX_JSON_DEPTH) {
    state.depthCapped = true;
    pushPreviewChunk(state, `"[Max depth ${MAX_JSON_DEPTH} exceeded]"`);
    return;
  }
  if (Array.isArray(value)) {
    appendPrettyArray(value, depth, state);
    return;
  }
  if (isPlainObject(value) && !(value instanceof Date)) {
    appendPrettyObject(value, depth, state);
    return;
  }
  const serialized = JSON.stringify(value);
  pushPreviewChunk(state, serialized ?? 'null');
}

export function serializeSortedPayloadPreview(
  payload: unknown,
  maxChars = MAX_JSON_PREVIEW_CHARS,
): SerializedPreviewResult {
  if (isJsonOmittedValue(payload)) {
    return {
      text: '',
      truncated: false,
      error: 'Unable to serialize Sorted JSON payload.',
    };
  }
  try {
    const state: PreviewPrintState = {
      chunks: [],
      length: 0,
      maxChars,
      charLimitHit: false,
      depthCapped: false,
    };
    appendPrettyValue(payload, 0, state);
    return {
      text: state.chunks.join(''),
      truncated: state.charLimitHit || state.depthCapped,
      error: null,
    };
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      return {
        text: '',
        truncated: false,
        error: 'Sorted JSON payload exceeds browser serialization limits.',
      };
    }
    return {
      text: '',
      truncated: false,
      error: toErrorMessage(err, 'Sorted JSON preview unavailable: payload exceeds browser limits.'),
    };
  }
}

function sanitizeFilenameSegment(rawName: string, fallback: string): string {
  const withoutExt = rawName.replace(/\.json$/i, '').trim();
  if (!withoutExt) return fallback;
  const slug = slugifyFilename(withoutExt)
    .slice(0, MAX_FILENAME_SEGMENT_CHARS)
    .replace(/-+$/g, '');
  return slug || fallback;
}

export function buildSortedJsonFilename(
  sourceFilename: string | null,
  target: CompareTarget,
): string {
  if (sourceFilename && sourceFilename.trim() !== '') {
    const base = sanitizeFilenameSegment(sourceFilename, target);
    return `${base}-sorted-${target}.json`;
  }
  return `${target}-sorted.json`;
}

export function buildDiffReportFilename(
  baselineFilename: string | null,
  comparisonFilename: string | null,
): string {
  const hasA = Boolean(baselineFilename && baselineFilename.trim() !== '');
  const hasB = Boolean(comparisonFilename && comparisonFilename.trim() !== '');
  if (hasA && hasB) {
    const baseA = sanitizeFilenameSegment(baselineFilename ?? '', 'baseline');
    const baseB = sanitizeFilenameSegment(comparisonFilename ?? '', 'comparison');
    return `${baseA}-vs-${baseB}-diff-report.json`;
  }
  if (hasA || hasB) {
    const base = sanitizeFilenameSegment(baselineFilename ?? comparisonFilename ?? '', 'wrangler');
    return `${base}-diff-report.json`;
  }
  return 'wrangler-diff-report.json';
}

function toDiffReportRecord(record: ComparedRecord): DiffReportRecord {
  const entry: DiffReportRecord = {
    key: record.key,
    status: record.status,
    fieldDiffs: record.fieldDiffs,
  };
  if (record.duplicateWarning) entry.duplicateWarning = true;
  if (record.missingKey) entry.missingKey = true;
  return entry;
}

export function buildDiffReport(
  result: CompareResult,
  options: CompareOptions,
  baselineFilename: string | null,
  comparisonFilename: string | null,
): DiffReportPayload {
  return {
    generatedAt: new Date().toISOString(),
    baselineFilename,
    comparisonFilename,
    options,
    isIdentical: result.isIdentical,
    depthExceeded: result.depthExceeded,
    summary: {
      ...result.counts,
      totalRecords: result.records.length,
      duplicateKeyCount: result.duplicateKeyCount,
      missingKeyCount: result.missingKeyCount,
    },
    records: result.records.map(toDiffReportRecord),
  };
}

export function serializeDiffReport(
  result: CompareResult,
  options: CompareOptions,
  baselineFilename: string | null,
  comparisonFilename: string | null,
): string {
  try {
    return JSON.stringify(
      buildDiffReport(result, options, baselineFilename, comparisonFilename),
      null,
      2,
    );
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      throw new Error('Diff Report JSON exceeds browser serialization limits.');
    }
    throw err;
  }
}
