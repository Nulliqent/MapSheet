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
  MAX_JSON_DEPTH,
  setSafeOwnProperty,
  setValueAtPath,
  sortArrayByKey,
} from './jsonCompareSort';

export const MAX_JSON_FILE_BYTES = 20 * 1024 * 1024;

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

export function formatJsonText(raw: string): string {
  const parsed = parseJsonInput(raw);
  if (parsed.status !== 'valid') {
    throw new Error(parsed.status === 'invalid' ? parsed.error : 'JSON input is empty.');
  }
  return JSON.stringify(parsed.value, null, 2);
}

export function minifyJsonText(raw: string): string {
  const parsed = parseJsonInput(raw);
  if (parsed.status !== 'valid') {
    throw new Error(parsed.status === 'invalid' ? parsed.error : 'JSON input is empty.');
  }
  return JSON.stringify(parsed.value);
}

export function sortJsonKeysText(raw: string): string {
  const parsed = parseJsonInput(raw);
  if (parsed.status !== 'valid') {
    throw new Error(parsed.status === 'invalid' ? parsed.error : 'JSON input is empty.');
  }
  return JSON.stringify(sortKeysDeep(parsed.value), null, 2);
}

export function validateJsonFile(file: File): string | null {
  if (file.size > MAX_JSON_FILE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `File "${file.name}" (${sizeMb} MB) exceeds the 20 MB size limit.`;
  }
  const hasJsonExt = file.name.toLowerCase().endsWith('.json');
  const hasAllowedMime =
    !file.type || file.type.includes('json') || file.type.startsWith('text/');
  if (!hasJsonExt && !hasAllowedMime) {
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

function diffObjects(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  prefix: string,
  depth: number,
  options: CompareOptions,
  diffs: FieldDiff[],
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  let depthExceeded = false;

  for (const key of keysA) {
    const fieldPath = prefix ? `${prefix}.${key}` : key;
    if (!hasOwnKey(b, key)) {
      diffs.push({
        path: fieldPath,
        kind: 'removed',
        before: getSafeOwnValue(a, key),
        after: undefined,
      });
    } else if (
      diffValues(getSafeOwnValue(a, key), getSafeOwnValue(b, key), fieldPath, depth + 1, options, diffs)
    ) {
      depthExceeded = true;
    }
  }

  for (const key of keysB) {
    if (!hasOwnKey(a, key)) {
      const fieldPath = prefix ? `${prefix}.${key}` : key;
      diffs.push({
        path: fieldPath,
        kind: 'added',
        before: undefined,
        after: getSafeOwnValue(b, key),
      });
    }
  }

  if (!options.ignoreKeyOrder) {
    const order = hasSharedKeyOrderMismatch(keysA, keysB, a, b);
    if (order.mismatch) {
      diffs.push({
        path: prefix ? `${prefix}.(key order)` : '(key order)',
        kind: 'changed',
        before: order.sharedA.join(', '),
        after: order.sharedB.join(', '),
      });
    }
  }

  return depthExceeded;
}

function diffArrays(
  a: unknown[],
  b: unknown[],
  prefix: string,
  depth: number,
  options: CompareOptions,
  diffs: FieldDiff[],
): boolean {
  const maxLen = Math.max(a.length, b.length);
  let depthExceeded = false;

  for (let i = 0; i < maxLen; i += 1) {
    const itemPath = prefix ? `${prefix}[${i}]` : `[${i}]`;
    if (i >= b.length) {
      diffs.push({ path: itemPath, kind: 'removed', before: a[i], after: undefined });
    } else if (i >= a.length) {
      diffs.push({ path: itemPath, kind: 'added', before: undefined, after: b[i] });
    } else if (diffValues(a[i], b[i], itemPath, depth + 1, options, diffs)) {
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
  options: CompareOptions,
  diffs: FieldDiff[],
): boolean {
  if (depth > MAX_JSON_DEPTH) {
    diffs.push({
      path: path || '$',
      kind: 'changed',
      before: `[Max depth ${MAX_JSON_DEPTH} exceeded]`,
      after: `[Max depth ${MAX_JSON_DEPTH} exceeded]`,
    });
    return true;
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    return diffObjects(a, b, path, depth, options, diffs);
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return diffArrays(a, b, path, depth, options, diffs);
  }
  if (a !== b) {
    diffs.push({ path: path || '$', kind: 'changed', before: a, after: b });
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
    if (diffValues(baselineArr[i], comparisonArr[i], '', 1, options, fieldDiffs)) {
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

export function compareJsonValues(
  baseline: unknown,
  comparison: unknown,
  options: CompareOptions,
): CompareResult {
  const targetA = options.arrayPath ? getValueAtPath(baseline, options.arrayPath) : baseline;
  const targetB = options.arrayPath ? getValueAtPath(comparison, options.arrayPath) : comparison;

  let records: ComparedRecord[];
  let depthExceeded = false;
  let duplicateKeyCount = 0;
  let missingKeyCount = 0;
  let sortedArrA: unknown[] | null = null;
  let sortedArrB: unknown[] | null = null;

  if (Array.isArray(targetA) && Array.isArray(targetB)) {
    sortedArrA = sortArrayByKey(targetA, options.sortField, options.sortDirection);
    sortedArrB = sortArrayByKey(targetB, options.sortField, options.sortDirection);

    if (options.sortField && options.matchByKey) {
      const keyedRes = compareArraysByKey(
        sortedArrA,
        sortedArrB,
        options.sortField,
        options.sortDirection,
        (a, b) => {
          const fieldDiffs: FieldDiff[] = [];
          const exceeded = diffValues(a, b, '', 1, options, fieldDiffs);
          return { fieldDiffs, depthExceeded: exceeded };
        },
      );
      records = keyedRes.records;
      duplicateKeyCount = keyedRes.duplicateKeyCount;
      missingKeyCount = keyedRes.missingKeyCount;
      depthExceeded = keyedRes.depthExceeded;
    } else {
      const indexRes = compareArrayPairByIndex(sortedArrA, sortedArrB, options);
      records = indexRes.records;
      depthExceeded = indexRes.depthExceeded;
      if (options.sortField) {
        const keyCounts = countMissingKeyItems(sortedArrA, sortedArrB, options.sortField);
        duplicateKeyCount = keyCounts.duplicateKeyCount;
        missingKeyCount = keyCounts.missingKeyCount;
      }
    }
  } else {
    const fieldDiffs: FieldDiff[] = [];
    depthExceeded = diffValues(targetA, targetB, '', 0, options, fieldDiffs);
    records = [
      {
        key: 'Root',
        status: fieldDiffs.length === 0 ? 'identical' : 'changed',
        baseline: targetA,
        comparison: targetB,
        fieldDiffs,
      },
    ];
  }

  const canSortKeys =
    !depthExceeded && !exceedsMaxDepth(baseline) && !exceedsMaxDepth(comparison);
  const sortedBaseline = buildSortedPayload(
    baseline,
    sortedArrA,
    options.arrayPath,
    options.ignoreKeyOrder,
    canSortKeys,
  );
  const sortedComparison = buildSortedPayload(
    comparison,
    sortedArrB,
    options.arrayPath,
    options.ignoreKeyOrder,
    canSortKeys,
  );

  const counts = summarizeCounts(records);
  const isIdentical =
    !depthExceeded && counts.changed === 0 && counts.added === 0 && counts.removed === 0;

  return {
    isIdentical,
    counts,
    duplicateKeyCount,
    missingKeyCount,
    sortedBaseline,
    sortedComparison,
    records,
    depthExceeded,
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

export function formatDiffValue(value: unknown): string {
  if (value === undefined) return '(missing)';
  if (value === null) return 'null';
  const raw =
    typeof value === 'string'
      ? JSON.stringify(value)
      : typeof value === 'number' || typeof value === 'boolean'
        ? String(value)
        : JSON.stringify(value);
  if (raw.length > MAX_DISPLAY_VALUE_CHARS) {
    return `${raw.slice(0, MAX_DISPLAY_VALUE_CHARS)}…`;
  }
  return raw;
}
