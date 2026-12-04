import type {
  ComparedRecord,
  CompareOptions,
  CompareResult,
  CompareTarget,
  DiffReportPayload,
  DiffReportRecord,
} from '../types/jsonCompare';
import { downloadJsonFile, slugifyFilename, tokenizeJson } from './jsonPreview';
import type { JsonToken } from './jsonPreview';
import { toErrorMessage } from './jsonCompare';

export { downloadJsonFile };

export const DIFF_PAGE_SIZE = 50;
export const MAX_JSON_PREVIEW_CHARS = 50_000;
export const MAX_JSON_PREVIEW_TOKENS = 5_000;
const MAX_FILENAME_SEGMENT_CHARS = 80;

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
    return JSON.stringify(payload, null, 2);
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      throw new Error('Sorted JSON payload exceeds browser serialization limits.');
    }
    throw err;
  }
}

export interface SerializedPreviewResult {
  text: string;
  error: string | null;
}

export function serializeSortedPayloadPreview(payload: unknown): SerializedPreviewResult {
  try {
    return { text: serializeSortedPayload(payload), error: null };
  } catch (err: unknown) {
    return {
      text: '',
      error: toErrorMessage(err, 'Sorted JSON preview unavailable: payload exceeds browser limits.'),
    };
  }
}

export interface TruncatedJsonPreview {
  tokens: JsonToken[];
  truncated: boolean;
  totalChars: number;
  shownChars: number;
}

function sliceAtLineBoundary(fullText: string, maxChars: number): string {
  const candidate = fullText.slice(0, maxChars);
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
): TruncatedJsonPreview {
  const truncatedByChars = fullText.length > maxChars;
  const previewText = truncatedByChars ? sliceAtLineBoundary(fullText, maxChars) : fullText;
  const allTokens = tokenizeJson(previewText);
  const truncatedByTokens = allTokens.length > maxTokens;
  const tokens = truncatedByTokens ? allTokens.slice(0, maxTokens) : allTokens;
  const shownChars = truncatedByTokens
    ? tokens.reduce((sum, tok) => sum + tok.text.length, 0)
    : previewText.length;

  return {
    tokens,
    truncated: truncatedByChars || truncatedByTokens,
    totalChars: fullText.length,
    shownChars,
  };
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
