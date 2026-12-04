import type {
  ComparedRecord,
  FieldDiff,
  SortDirection,
} from '../types/jsonCompare';

export const MAX_JSON_DEPTH = 64;
export const MAX_DISCOVERED_PATHS = 500;

const DANGEROUS_PATH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);
const NATURAL_CHUNK_RE = /(\d+)/;
const DIGITS_ONLY_RE = /^\d+$/;

export function isUnsafePathSegment(segment: string): boolean {
  return DANGEROUS_PATH_SEGMENTS.has(segment);
}

export function hasOwnKey(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

export function getSafeOwnValue(obj: Record<string, unknown>, key: string): unknown {
  if (!hasOwnKey(obj, key)) return undefined;
  return Object.getOwnPropertyDescriptor(obj, key)?.value;
}

export function setSafeOwnProperty(
  target: Record<string, unknown>,
  key: string,
  value: unknown,
): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getValueAtPath(root: unknown, dotPath: string): unknown {
  if (!dotPath) return undefined;
  const segments = dotPath.split('.');
  let current: unknown = root;
  for (const segment of segments) {
    if (isUnsafePathSegment(segment)) return undefined;
    if (!isPlainObject(current) || !hasOwnKey(current, segment)) return undefined;
    current = getSafeOwnValue(current, segment);
  }
  return current;
}

export function setValueAtPath(
  root: unknown,
  dotPath: string,
  nextValue: unknown,
  depth = 0,
): unknown {
  if (depth > MAX_JSON_DEPTH || !dotPath || !isPlainObject(root)) {
    return root;
  }
  const segments = dotPath.split('.');
  if (segments.some((seg) => isUnsafePathSegment(seg))) {
    return root;
  }
  return setSegmentsRecursive(root, segments, 0, nextValue);
}

function setSegmentsRecursive(
  obj: Record<string, unknown>,
  segments: string[],
  index: number,
  nextValue: unknown,
): Record<string, unknown> {
  const segment = segments[index];
  if (!hasOwnKey(obj, segment)) {
    return obj;
  }
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(obj)) {
    setSafeOwnProperty(clone, key, getSafeOwnValue(obj, key));
  }
  if (index === segments.length - 1) {
    setSafeOwnProperty(clone, segment, nextValue);
    return clone;
  }
  const child = getSafeOwnValue(obj, segment);
  if (!isPlainObject(child)) {
    return obj;
  }
  setSafeOwnProperty(clone, segment, setSegmentsRecursive(child, segments, index + 1, nextValue));
  return clone;
}

function collectArrayPaths(
  value: unknown,
  prefix: string,
  depth: number,
  found: Set<string>,
): void {
  if (depth > MAX_JSON_DEPTH || found.size >= MAX_DISCOVERED_PATHS || !isPlainObject(value)) {
    return;
  }
  for (const key of Object.keys(value)) {
    if (found.size >= MAX_DISCOVERED_PATHS) break;
    if (isUnsafePathSegment(key)) continue;
    const child = getSafeOwnValue(value, key);
    const nextPath = prefix ? `${prefix}.${key}` : key;
    if (Array.isArray(child)) {
      found.add(nextPath);
    } else if (isPlainObject(child)) {
      collectArrayPaths(child, nextPath, depth + 1, found);
    }
  }
}

export function discoverWrapperArrayPaths(baseline: unknown, comparison: unknown): string[] {
  if (!isPlainObject(baseline) || !isPlainObject(comparison)) {
    return [];
  }
  const paths = new Set<string>();
  collectArrayPaths(baseline, '', 0, paths);
  collectArrayPaths(comparison, '', 0, paths);
  return Array.from(paths)
    .slice(0, MAX_DISCOVERED_PATHS)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function collectLeafPaths(
  value: unknown,
  prefix: string,
  depth: number,
  found: Set<string>,
): void {
  if (depth > MAX_JSON_DEPTH || found.size >= MAX_DISCOVERED_PATHS || !isPlainObject(value)) {
    return;
  }
  for (const key of Object.keys(value)) {
    if (found.size >= MAX_DISCOVERED_PATHS) break;
    if (isUnsafePathSegment(key)) continue;
    const child = getSafeOwnValue(value, key);
    const nextPath = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(child)) {
      collectLeafPaths(child, nextPath, depth + 1, found);
    } else if (!Array.isArray(child)) {
      found.add(nextPath);
    }
  }
}

export function discoverCompareKeys(
  baselineArr: unknown[],
  comparisonArr: unknown[],
): string[] {
  const keys = new Set<string>();
  for (const item of baselineArr) {
    if (keys.size >= MAX_DISCOVERED_PATHS) break;
    collectLeafPaths(item, '', 0, keys);
  }
  for (const item of comparisonArr) {
    if (keys.size >= MAX_DISCOVERED_PATHS) break;
    collectLeafPaths(item, '', 0, keys);
  }
  return Array.from(keys).slice(0, MAX_DISCOVERED_PATHS);
}

function compareDigitChunks(a: string, b: string): number {
  const normA = a.replace(/^0+/, '');
  const normB = b.replace(/^0+/, '');
  if (normA.length !== normB.length) {
    return normA.length - normB.length;
  }
  if (normA !== normB) {
    return normA < normB ? -1 : 1;
  }
  return 0;
}

function compareNaturalChunk(chunkA: string, chunkB: string): number {
  if (chunkA === chunkB) return 0;
  if (DIGITS_ONLY_RE.test(chunkA) && DIGITS_ONLY_RE.test(chunkB)) {
    return compareDigitChunks(chunkA, chunkB);
  }
  const lowerA = chunkA.toLowerCase();
  const lowerB = chunkB.toLowerCase();
  if (lowerA !== lowerB) {
    return lowerA < lowerB ? -1 : 1;
  }
  return chunkA < chunkB ? -1 : 1;
}

export function compareStringsNatural(a: string, b: string): number {
  if (a === b) return 0;
  const partsA = a.split(NATURAL_CHUNK_RE);
  const partsB = b.split(NATURAL_CHUNK_RE);
  const limit = Math.min(partsA.length, partsB.length);

  for (let i = 0; i < limit; i += 1) {
    const cmp = compareNaturalChunk(partsA[i], partsB[i]);
    if (cmp !== 0) return cmp;
  }

  return a < b ? -1 : 1;
}

function getSortTypeRank(value: unknown): number {
  if (typeof value === 'boolean') return 0;
  if (typeof value === 'number') return 1;
  if (typeof value === 'string') return 2;
  return 3;
}

function safeFallbackString(value: unknown): string {
  try {
    return String(value);
  } catch {
    return '[unserializable]';
  }
}

function safeSerializeForSort(value: unknown): string {
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return safeFallbackString(value);
  }
}

function comparePresentValues(a: unknown, b: unknown): number {
  const rankA = getSortTypeRank(a);
  const rankB = getSortTypeRank(b);
  if (rankA !== rankB) return rankA - rankB;

  if (typeof a === 'boolean' && typeof b === 'boolean') {
    return (a ? 1 : 0) - (b ? 1 : 0);
  }
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  if (typeof a === 'string' && typeof b === 'string') {
    return compareStringsNatural(a, b);
  }
  return compareStringsNatural(safeSerializeForSort(a), safeSerializeForSort(b));
}

export function isMissingCompareKey(value: unknown): boolean {
  return value === null || value === undefined;
}

export function compareSortValues(
  a: unknown,
  b: unknown,
  direction: SortDirection,
): number {
  const aMissing = isMissingCompareKey(a);
  const bMissing = isMissingCompareKey(b);
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;

  const base = comparePresentValues(a, b);
  return direction === 'asc' ? base : -base;
}

export function sortArrayByKey(
  items: unknown[],
  sortField: string,
  direction: SortDirection,
): unknown[] {
  if (!sortField) return [...items];
  const decorated = items.map((item) => ({
    item,
    keyValue: getValueAtPath(item, sortField),
  }));
  decorated.sort((a, b) => compareSortValues(a.keyValue, b.keyValue, direction));
  return decorated.map((entry) => entry.item);
}

interface CanonicalKeyInfo {
  canonical: string;
  baseText: string;
  typedText: string;
}

function safeQuoteString(value: string): string {
  try {
    return JSON.stringify(value);
  } catch {
    return `"${value.slice(0, 400)}…"`;
  }
}

function safeSerializeForKey(value: unknown): string {
  try {
    return JSON.stringify(value) ?? safeFallbackString(value);
  } catch {
    return safeFallbackString(value);
  }
}

function toCanonicalKeyInfo(value: unknown): CanonicalKeyInfo {
  if (typeof value === 'string') {
    return {
      canonical: `s:${value}`,
      baseText: value === '' ? '""' : value,
      typedText: safeQuoteString(value),
    };
  }
  if (typeof value === 'number') {
    const normalized = Object.is(value, -0) ? 0 : value;
    return {
      canonical: `n:${normalized}`,
      baseText: String(normalized),
      typedText: String(normalized),
    };
  }
  if (typeof value === 'boolean') {
    return {
      canonical: `b:${value}`,
      baseText: String(value),
      typedText: `${String(value)} (boolean)`,
    };
  }
  const serialized = safeSerializeForKey(value);
  return {
    canonical: `o:${serialized}`,
    baseText: serialized,
    typedText: serialized,
  };
}

interface KeyGroupEntry {
  info: CanonicalKeyInfo;
  keyValue: unknown;
  baselineItems: unknown[];
  comparisonItems: unknown[];
}

function partitionByKey(
  items: unknown[],
  sortField: string,
  targetSide: 'baseline' | 'comparison',
  groups: Map<string, KeyGroupEntry>,
  missing: unknown[],
): void {
  for (const item of items) {
    const keyValue = getValueAtPath(item, sortField);
    if (isMissingCompareKey(keyValue)) {
      missing.push(item);
      continue;
    }
    const info = toCanonicalKeyInfo(keyValue);
    let entry = groups.get(info.canonical);
    if (!entry) {
      entry = { info, keyValue, baselineItems: [], comparisonItems: [] };
      groups.set(info.canonical, entry);
    }
    if (targetSide === 'baseline') entry.baselineItems.push(item);
    else entry.comparisonItems.push(item);
  }
}

function findBaseTextCollisions(entries: KeyGroupEntry[]): Set<string> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    counts.set(entry.info.baseText, (counts.get(entry.info.baseText) ?? 0) + 1);
  }
  const collisions = new Set<string>();
  for (const [text, count] of counts.entries()) {
    if (count > 1) collisions.add(text);
  }
  return collisions;
}

export type ItemDiffFn = (
  a: unknown,
  b: unknown,
) => { fieldDiffs: FieldDiff[]; depthExceeded: boolean };

function buildSingleRecordPair(
  keyLabel: string,
  aItem: unknown,
  bItem: unknown,
  hasA: boolean,
  hasB: boolean,
  diffItem: ItemDiffFn,
  flags: { duplicateWarning?: boolean; missingKey?: boolean },
): { record: ComparedRecord; depthExceeded: boolean } {
  if (!hasB) {
    return {
      record: {
        key: keyLabel,
        status: 'removed',
        baseline: aItem,
        comparison: undefined,
        fieldDiffs: [{ path: '$', kind: 'removed', before: aItem, after: undefined }],
        ...flags,
      },
      depthExceeded: false,
    };
  }
  if (!hasA) {
    return {
      record: {
        key: keyLabel,
        status: 'added',
        baseline: undefined,
        comparison: bItem,
        fieldDiffs: [{ path: '$', kind: 'added', before: undefined, after: bItem }],
        ...flags,
      },
      depthExceeded: false,
    };
  }
  const { fieldDiffs, depthExceeded } = diffItem(aItem, bItem);
  return {
    record: {
      key: keyLabel,
      status: fieldDiffs.length === 0 ? 'identical' : 'changed',
      baseline: aItem,
      comparison: bItem,
      fieldDiffs,
      ...flags,
    },
    depthExceeded,
  };
}

export function countMissingKeyItems(
  baselineArr: unknown[],
  comparisonArr: unknown[],
  sortField: string,
): { duplicateKeyCount: number; missingKeyCount: number } {
  if (!sortField) return { duplicateKeyCount: 0, missingKeyCount: 0 };
  const groups = new Map<string, KeyGroupEntry>();
  const missingA: unknown[] = [];
  const missingB: unknown[] = [];
  partitionByKey(baselineArr, sortField, 'baseline', groups, missingA);
  partitionByKey(comparisonArr, sortField, 'comparison', groups, missingB);

  let duplicateKeyCount = 0;
  for (const entry of groups.values()) {
    if (entry.baselineItems.length > 1 || entry.comparisonItems.length > 1) {
      duplicateKeyCount += 1;
    }
  }
  return {
    duplicateKeyCount,
    missingKeyCount: Math.max(missingA.length, missingB.length),
  };
}

function appendKeyEntryRecords(
  entry: KeyGroupEntry,
  collisions: Set<string>,
  diffItem: ItemDiffFn,
  records: ComparedRecord[],
): { isDuplicate: boolean; depthExceeded: boolean } {
  const isDuplicate = entry.baselineItems.length > 1 || entry.comparisonItems.length > 1;
  const displayBase = collisions.has(entry.info.baseText)
    ? entry.info.typedText
    : entry.info.baseText;
  const maxOccurrences = Math.max(entry.baselineItems.length, entry.comparisonItems.length);
  let depthExceeded = false;

  for (let i = 0; i < maxOccurrences; i += 1) {
    const keyLabel = isDuplicate ? `${displayBase} #${i + 1}` : displayBase;
    const paired = buildSingleRecordPair(
      keyLabel,
      entry.baselineItems[i],
      entry.comparisonItems[i],
      i < entry.baselineItems.length,
      i < entry.comparisonItems.length,
      diffItem,
      isDuplicate ? { duplicateWarning: true } : {},
    );
    if (paired.depthExceeded) depthExceeded = true;
    records.push(paired.record);
  }

  return { isDuplicate, depthExceeded };
}

function appendMissingKeyRecords(
  missingA: unknown[],
  missingB: unknown[],
  diffItem: ItemDiffFn,
  records: ComparedRecord[],
): { missingKeyCount: number; depthExceeded: boolean } {
  const missingKeyCount = Math.max(missingA.length, missingB.length);
  let depthExceeded = false;

  for (let i = 0; i < missingKeyCount; i += 1) {
    const paired = buildSingleRecordPair(
      `(missing key) #${i + 1}`,
      missingA[i],
      missingB[i],
      i < missingA.length,
      i < missingB.length,
      diffItem,
      { missingKey: true },
    );
    if (paired.depthExceeded) depthExceeded = true;
    records.push(paired.record);
  }

  return { missingKeyCount, depthExceeded };
}

export function compareArraysByKey(
  baselineArr: unknown[],
  comparisonArr: unknown[],
  sortField: string,
  direction: SortDirection,
  diffItem: ItemDiffFn,
): {
  records: ComparedRecord[];
  duplicateKeyCount: number;
  missingKeyCount: number;
  depthExceeded: boolean;
} {
  const groups = new Map<string, KeyGroupEntry>();
  const missingA: unknown[] = [];
  const missingB: unknown[] = [];
  partitionByKey(baselineArr, sortField, 'baseline', groups, missingA);
  partitionByKey(comparisonArr, sortField, 'comparison', groups, missingB);

  const sortedEntries = Array.from(groups.values()).sort((a, b) =>
    compareSortValues(a.keyValue, b.keyValue, direction),
  );
  const collisions = findBaseTextCollisions(sortedEntries);
  const records: ComparedRecord[] = [];
  let duplicateKeyCount = 0;
  let depthExceeded = false;

  for (const entry of sortedEntries) {
    const entryRes = appendKeyEntryRecords(entry, collisions, diffItem, records);
    if (entryRes.isDuplicate) duplicateKeyCount += 1;
    if (entryRes.depthExceeded) depthExceeded = true;
  }

  const missingRes = appendMissingKeyRecords(missingA, missingB, diffItem, records);
  if (missingRes.depthExceeded) depthExceeded = true;

  return {
    records,
    duplicateKeyCount,
    missingKeyCount: missingRes.missingKeyCount,
    depthExceeded,
  };
}

