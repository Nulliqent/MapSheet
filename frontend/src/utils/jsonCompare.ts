import type {
  CompareCounts,
  ComparedRecord,
  CompareFilterMode,
  CompareOptions,
  CompareResult,
  FieldDiff,
  ParsedJsonState,
} from '../types/jsonCompare';
import {
  compareArraysByKey,
  countMissingKeyItems,
  getSafeOwnValue,
  getValueAtPath,
  hasOwnKey,
  isPlainObject,
  MAX_JSON_DEPTH,
  setSafeOwnProperty,
  setValueAtPath,
  sortArrayByKey,
} from './jsonCompareSort';

export {
  compareArraysByKey,
  compareSortValues,
  compareStringsNatural,
  discoverCompareKeys,
  discoverWrapperArrayPaths,
  getSafeOwnValue,
  getValueAtPath,
  hasOwnKey,
  isPlainObject,
  MAX_DISCOVERED_PATHS,
  MAX_JSON_DEPTH,
  setSafeOwnProperty,
  setValueAtPath,
  sortArrayByKey,
} from './jsonCompareSort';

export const MAX_JSON_FILE_BYTES = 20 * 1024 * 1024;

export function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function parseJsonInput(raw: string): ParsedJsonState {
  if (raw.trim() === '') {
    return { status: 'empty' };
  }
  if (raw.length > MAX_JSON_FILE_BYTES) {
    return {
      status: 'invalid',
      error: 'Input exceeds the 20 MB maximum size limit.',
    };
  }
  try {
    const value: unknown = JSON.parse(raw);
    return { status: 'valid', value };
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      return { status: 'invalid', error: 'Syntax error: Nesting depth exceeds parser limit.' };
    }
    const detail = err instanceof Error ? err.message : 'Unable to parse JSON.';
    return { status: 'invalid', error: `Syntax error: ${detail}` };
  }
}

function exceedsMaxDepth(value: unknown, depth = 0): boolean {
  if (depth > MAX_JSON_DEPTH) return true;
  if (Array.isArray(value)) {
    return value.some((item) => exceedsMaxDepth(item, depth + 1));
  }
  if (isPlainObject(value)) {
    return Object.keys(value).some((key) =>
      exceedsMaxDepth(getSafeOwnValue(value, key), depth + 1),
    );
  }
  return false;
}

export function sortKeysDeep(value: unknown, depth = 0): unknown {
  if (depth > MAX_JSON_DEPTH) {
    throw new Error(`Maximum nesting depth of ${MAX_JSON_DEPTH} levels exceeded.`);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sortKeysDeep(item, depth + 1));
  }
  if (isPlainObject(value)) {
    const sorted: Record<string, unknown> = {};
    const keys = Object.keys(value).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (const key of keys) {
      setSafeOwnProperty(sorted, key, sortKeysDeep(getSafeOwnValue(value, key), depth + 1));
    }
    return sorted;
  }
  return value;
}

function safeStringifyEditorText(value: unknown, indent?: number): string {
  try {
    const text = JSON.stringify(value, null, indent);
    if (text === undefined) {
      throw new Error('Unable to serialize JSON payload.');
    }
    if (text.length > MAX_JSON_FILE_BYTES) {
      throw new Error('Resulting JSON exceeds the 20 MB maximum size limit.');
    }
    return text;
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      throw new Error('JSON payload exceeds browser serialization limits.');
    }
    throw err;
  }
}

export function formatJsonText(raw: string): string {
  const parsed = parseJsonInput(raw);
  if (parsed.status !== 'valid') {
    throw new Error(parsed.status === 'invalid' ? parsed.error : 'JSON input is empty.');
  }
  return safeStringifyEditorText(parsed.value, 2);
}

export function minifyJsonText(raw: string): string {
  const parsed = parseJsonInput(raw);
  if (parsed.status !== 'valid') {
    throw new Error(parsed.status === 'invalid' ? parsed.error : 'JSON input is empty.');
  }
  return safeStringifyEditorText(parsed.value);
}

export function sortJsonKeysText(raw: string): string {
  const parsed = parseJsonInput(raw);
  if (parsed.status !== 'valid') {
    throw new Error(parsed.status === 'invalid' ? parsed.error : 'JSON input is empty.');
  }
  return safeStringifyEditorText(sortKeysDeep(parsed.value), 2);
}

export function validateJsonFile(file: File): string | null {
  if (file.size > MAX_JSON_FILE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `File "${file.name}" (${sizeMb} MB) exceeds the 20 MB size limit.`;
  }
  const hasJsonExt = file.name.toLowerCase().endsWith('.json');
  const mime = file.type.split(';')[0].trim().toLowerCase();
  const hasAllowedMime =
    mime === '' ||
    mime === 'application/json' ||
    mime === 'text/json' ||
    (mime.includes('/') && mime.endsWith('+json'));
  if (!hasJsonExt || !hasAllowedMime) {
    return `Unsupported file "${file.name}". Upload a .json file.`;
  }
  return null;
}

function hasSharedKeyOrderMismatch(
  keysA: string[],
  keysB: string[],
  objA: Record<string, unknown>,
  objB: Record<string, unknown>,
): { mismatch: boolean; sharedA: string[]; sharedB: string[] } {
  const sharedA = keysA.filter((k) => hasOwnKey(objB, k));
  const sharedB = keysB.filter((k) => hasOwnKey(objA, k));
  const mismatch = sharedA.some((k, idx) => sharedB[idx] !== k);
  return { mismatch, sharedA, sharedB };
}

interface DiffContext {
  options: CompareOptions;
  diffs: FieldDiff[];
}

function joinFieldPath(prefix: string, key: string): string {
  return prefix ? `${prefix}.${key}` : key;
}

function collectAddedKeys(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  prefix: string,
  diffs: FieldDiff[],
): void {
  for (const key of Object.keys(b)) {
    if (!hasOwnKey(a, key)) {
      diffs.push({
        path: joinFieldPath(prefix, key),
        kind: 'added',
        before: undefined,
        after: getSafeOwnValue(b, key),
      });
    }
  }
}

function appendKeyOrderDiff(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  prefix: string,
  diffs: FieldDiff[],
): void {
  const order = hasSharedKeyOrderMismatch(Object.keys(a), Object.keys(b), a, b);
  if (!order.mismatch) return;
  diffs.push({
    path: joinFieldPath(prefix, '(key order)'),
    kind: 'changed',
    before: order.sharedA.join(', '),
    after: order.sharedB.join(', '),
  });
}

function diffObjects(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  prefix: string,
  depth: number,
  ctx: DiffContext,
): boolean {
  let depthExceeded = false;

  for (const key of Object.keys(a)) {
    const fieldPath = joinFieldPath(prefix, key);
    if (!hasOwnKey(b, key)) {
      ctx.diffs.push({
        path: fieldPath,
        kind: 'removed',
        before: getSafeOwnValue(a, key),
        after: undefined,
      });
    } else if (
      diffValues(getSafeOwnValue(a, key), getSafeOwnValue(b, key), fieldPath, depth + 1, ctx)
    ) {
      depthExceeded = true;
    }
  }

  collectAddedKeys(a, b, prefix, ctx.diffs);
  if (!ctx.options.ignoreKeyOrder) {
    appendKeyOrderDiff(a, b, prefix, ctx.diffs);
  }

  return depthExceeded;
}

function diffArrays(
  a: unknown[],
  b: unknown[],
  prefix: string,
  depth: number,
  ctx: DiffContext,
): boolean {
  const maxLen = Math.max(a.length, b.length);
  let depthExceeded = false;

  for (let i = 0; i < maxLen; i += 1) {
    const itemPath = prefix ? `${prefix}[${i}]` : `[${i}]`;
    if (i >= b.length) {
      ctx.diffs.push({ path: itemPath, kind: 'removed', before: a[i], after: undefined });
    } else if (i >= a.length) {
      ctx.diffs.push({ path: itemPath, kind: 'added', before: undefined, after: b[i] });
    } else if (diffValues(a[i], b[i], itemPath, depth + 1, ctx)) {
      depthExceeded = true;
    }
  }

  return depthExceeded;
}

function diffValues(
  a: unknown,
  b: unknown,
  path: string,
  depth: number,
  ctx: DiffContext,
): boolean {
  if (depth > MAX_JSON_DEPTH) {
    ctx.diffs.push({
      path: path || '$',
      kind: 'changed',
      before: `[Max depth ${MAX_JSON_DEPTH} exceeded]`,
      after: `[Max depth ${MAX_JSON_DEPTH} exceeded]`,
    });
    return true;
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    return diffObjects(a, b, path, depth, ctx);
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return diffArrays(a, b, path, depth, ctx);
  }
  if (a !== b) {
    ctx.diffs.push({ path: path || '$', kind: 'changed', before: a, after: b });
  }
  return false;
}

function compareArrayPairByIndex(
  baselineArr: unknown[],
  comparisonArr: unknown[],
  options: CompareOptions,
): { records: ComparedRecord[]; depthExceeded: boolean } {
  const maxLen = Math.max(baselineArr.length, comparisonArr.length);
  const records: ComparedRecord[] = [];
  let depthExceeded = false;

  for (let i = 0; i < maxLen; i += 1) {
    const key = `[${i}]`;
    if (i >= comparisonArr.length) {
      records.push({
        key,
        status: 'removed',
        baseline: baselineArr[i],
        comparison: undefined,
        fieldDiffs: [{ path: '$', kind: 'removed', before: baselineArr[i], after: undefined }],
      });
      continue;
    }
    if (i >= baselineArr.length) {
      records.push({
        key,
        status: 'added',
        baseline: undefined,
        comparison: comparisonArr[i],
        fieldDiffs: [{ path: '$', kind: 'added', before: undefined, after: comparisonArr[i] }],
      });
      continue;
    }
    const fieldDiffs: FieldDiff[] = [];
    if (diffValues(baselineArr[i], comparisonArr[i], '', 1, { options, diffs: fieldDiffs })) {
      depthExceeded = true;
    }
    records.push({
      key,
      status: fieldDiffs.length === 0 ? 'identical' : 'changed',
      baseline: baselineArr[i],
      comparison: comparisonArr[i],
      fieldDiffs,
    });
  }

  return { records, depthExceeded };
}

function summarizeCounts(records: ComparedRecord[]): CompareCounts {
  const counts: CompareCounts = { identical: 0, changed: 0, added: 0, removed: 0 };
  for (const record of records) {
    counts[record.status] += 1;
  }
  return counts;
}

export function extractTargetArrays(
  baseline: unknown,
  comparison: unknown,
  arrayPath: string | null,
): { baselineArr: unknown[]; comparisonArr: unknown[] } | null {
  const targetA = arrayPath ? getValueAtPath(baseline, arrayPath) : baseline;
  const targetB = arrayPath ? getValueAtPath(comparison, arrayPath) : comparison;
  if (Array.isArray(targetA) && Array.isArray(targetB)) {
    return { baselineArr: targetA, comparisonArr: targetB };
  }
  return null;
}

function buildSortedPayload(
  rootValue: unknown,
  sortedArr: unknown[] | null,
  arrayPath: string | null,
  ignoreKeyOrder: boolean,
  canSortKeys: boolean,
): unknown {
  let result = rootValue;
  if (sortedArr !== null) {
    result = arrayPath ? setValueAtPath(rootValue, arrayPath, sortedArr) : sortedArr;
  }
  if (ignoreKeyOrder && canSortKeys) {
    return sortKeysDeep(result);
  }
  return result;
}

interface TargetComparisonOutcome {
  records: ComparedRecord[];
  depthExceeded: boolean;
  duplicateKeyCount: number;
  missingKeyCount: number;
  sortedArrA: unknown[] | null;
  sortedArrB: unknown[] | null;
}

function compareArrayTargets(
  targetA: unknown[],
  targetB: unknown[],
  options: CompareOptions,
): TargetComparisonOutcome {
  const sortedArrA = sortArrayByKey(targetA, options.sortField, options.sortDirection);
  const sortedArrB = sortArrayByKey(targetB, options.sortField, options.sortDirection);

  if (options.sortField && options.matchByKey) {
    const keyed = compareArraysByKey(
      sortedArrA,
      sortedArrB,
      options.sortField,
      options.sortDirection,
      (a, b) => {
        const fieldDiffs: FieldDiff[] = [];
        const exceeded = diffValues(a, b, '', 1, { options, diffs: fieldDiffs });
        return { fieldDiffs, depthExceeded: exceeded };
      },
    );
    return { ...keyed, sortedArrA, sortedArrB };
  }

  const indexRes = compareArrayPairByIndex(sortedArrA, sortedArrB, options);
  const keyCounts = options.sortField
    ? countMissingKeyItems(sortedArrA, sortedArrB, options.sortField)
    : { duplicateKeyCount: 0, missingKeyCount: 0 };

  return {
    records: indexRes.records,
    depthExceeded: indexRes.depthExceeded,
    ...keyCounts,
    sortedArrA,
    sortedArrB,
  };
}

function compareResolvedTargets(
  targetA: unknown,
  targetB: unknown,
  options: CompareOptions,
): TargetComparisonOutcome {
  if (Array.isArray(targetA) && Array.isArray(targetB)) {
    return compareArrayTargets(targetA, targetB, options);
  }
  const fieldDiffs: FieldDiff[] = [];
  const depthExceeded = diffValues(targetA, targetB, '', 0, { options, diffs: fieldDiffs });
  return {
    records: [
      {
        key: 'Root',
        status: fieldDiffs.length === 0 ? 'identical' : 'changed',
        baseline: targetA,
        comparison: targetB,
        fieldDiffs,
      },
    ],
    depthExceeded,
    duplicateKeyCount: 0,
    missingKeyCount: 0,
    sortedArrA: null,
    sortedArrB: null,
  };
}

export function compareJsonValues(
  baseline: unknown,
  comparison: unknown,
  options: CompareOptions,
): CompareResult {
  const targetA = options.arrayPath ? getValueAtPath(baseline, options.arrayPath) : baseline;
  const targetB = options.arrayPath ? getValueAtPath(comparison, options.arrayPath) : comparison;
  const outcome = compareResolvedTargets(targetA, targetB, options);

  const canSortKeys =
    !outcome.depthExceeded && !exceedsMaxDepth(baseline) && !exceedsMaxDepth(comparison);
  const sortedBaseline = buildSortedPayload(
    baseline,
    outcome.sortedArrA,
    options.arrayPath,
    options.ignoreKeyOrder,
    canSortKeys,
  );
  const sortedComparison = buildSortedPayload(
    comparison,
    outcome.sortedArrB,
    options.arrayPath,
    options.ignoreKeyOrder,
    canSortKeys,
  );

  const counts = summarizeCounts(outcome.records);
  const isIdentical =
    !outcome.depthExceeded && counts.changed === 0 && counts.added === 0 && counts.removed === 0;

  return {
    isIdentical,
    counts,
    duplicateKeyCount: outcome.duplicateKeyCount,
    missingKeyCount: outcome.missingKeyCount,
    sortedBaseline,
    sortedComparison,
    records: outcome.records,
    depthExceeded: outcome.depthExceeded,
  };
}

export function filterComparedRecords(
  records: ComparedRecord[],
  filterMode: CompareFilterMode,
): ComparedRecord[] {
  if (filterMode === 'identical') {
    return records.filter((r) => r.status === 'identical');
  }
  if (filterMode === 'changes') {
    return records.filter((r) => r.status !== 'identical');
  }
  return records;
}

const MAX_DISPLAY_VALUE_CHARS = 400;

interface SnippetBuilder {
  chunks: string[];
  length: number;
  budget: number;
  truncated: boolean;
}

function safeJsonStringLiteral(value: string): string {
  const sliced =
    value.length > MAX_DISPLAY_VALUE_CHARS ? value.slice(0, MAX_DISPLAY_VALUE_CHARS) : value;
  try {
    return JSON.stringify(sliced);
  } catch {
    return `"${sliced}"`;
  }
}

function pushSnippet(builder: SnippetBuilder, piece: string): boolean {
  builder.chunks.push(piece);
  builder.length += piece.length;
  if (builder.length >= builder.budget) {
    builder.truncated = true;
    return true;
  }
  return false;
}

function appendBoundedArray(arr: unknown[], builder: SnippetBuilder, depth: number): void {
  if (pushSnippet(builder, '[')) return;
  for (let i = 0; i < arr.length; i += 1) {
    if (i > 0 && pushSnippet(builder, ',')) return;
    appendBoundedValue(arr[i] === undefined ? null : arr[i], builder, depth + 1);
    if (builder.truncated) return;
  }
  pushSnippet(builder, ']');
}

function appendBoundedObject(
  obj: Record<string, unknown>,
  builder: SnippetBuilder,
  depth: number,
): void {
  if (pushSnippet(builder, '{')) return;
  let first = true;
  for (const key of Object.keys(obj)) {
    const val = getSafeOwnValue(obj, key);
    if (val === undefined) continue;
    if (!first && pushSnippet(builder, ',')) return;
    first = false;
    if (pushSnippet(builder, `${safeJsonStringLiteral(key)}:`)) return;
    appendBoundedValue(val, builder, depth + 1);
    if (builder.truncated) return;
  }
  pushSnippet(builder, '}');
}

function appendBoundedScalar(value: unknown, builder: SnippetBuilder): boolean {
  if (value === null) {
    pushSnippet(builder, 'null');
    return true;
  }
  if (typeof value === 'string') {
    if (value.length > MAX_DISPLAY_VALUE_CHARS) {
      builder.truncated = true;
    }
    pushSnippet(builder, safeJsonStringLiteral(value));
    return true;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    pushSnippet(builder, String(value));
    return true;
  }
  return false;
}

function appendBoundedValue(value: unknown, builder: SnippetBuilder, depth: number): void {
  if (builder.truncated || appendBoundedScalar(value, builder)) return;
  if (depth > MAX_JSON_DEPTH) {
    pushSnippet(builder, '"[Max depth]"');
    return;
  }
  if (Array.isArray(value)) {
    appendBoundedArray(value, builder, depth);
    return;
  }
  if (isPlainObject(value)) {
    appendBoundedObject(value, builder, depth);
    return;
  }
  try {
    pushSnippet(builder, JSON.stringify(value) ?? String(value));
  } catch {
    pushSnippet(builder, '[Unserializable]');
  }
}

export function formatDiffValue(value: unknown): string {
  if (value === undefined) return '(missing)';
  if (value === null) return 'null';
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  try {
    const builder: SnippetBuilder = {
      chunks: [],
      length: 0,
      budget: MAX_DISPLAY_VALUE_CHARS + 1,
      truncated: false,
    };
    appendBoundedValue(value, builder, 0);
    const raw = builder.chunks.join('');
    if (raw.length > MAX_DISPLAY_VALUE_CHARS || builder.truncated) {
      return `${raw.slice(0, MAX_DISPLAY_VALUE_CHARS)}…`;
    }
    return raw;
  } catch {
    return '[Unserializable value]';
  }
}
