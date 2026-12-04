import { useMemo, useState } from 'react';
import type {
  ComparedRecord,
  CompareFilterMode,
  CompareResult,
  CompareTarget,
  ParsedJsonState,
  SortDirection,
} from '../types/jsonCompare';
import {
  compareJsonValues,
  discoverCompareKeys,
  discoverWrapperArrayPaths,
  extractTargetArrays,
  filterComparedRecords,
  formatJsonText,
  minifyJsonText,
  parseJsonInput,
  sortJsonKeysText,
  validateJsonFile,
} from '../utils/jsonCompare';

export interface JsonCompareState {
  baselineText: string;
  comparisonText: string;
  baselineFilename: string | null;
  comparisonFilename: string | null;
  baselineParsed: ParsedJsonState;
  comparisonParsed: ParsedJsonState;
  baselineError: string | null;
  comparisonError: string | null;
  arrayPaths: string[];
  arrayPath: string | null;
  compareKeys: string[];
  sortField: string;
  sortDirection: SortDirection;
  matchByKey: boolean;
  ignoreKeyOrder: boolean;
  filterMode: CompareFilterMode;
  compareResult: CompareResult | null;
  filteredRecords: ComparedRecord[];
  setArrayPath: (path: string | null) => void;
  setSortField: (field: string) => void;
  setSortDirection: (dir: SortDirection) => void;
  setMatchByKey: (match: boolean) => void;
  setIgnoreKeyOrder: (ignore: boolean) => void;
  setFilterMode: (mode: CompareFilterMode) => void;
  updateText: (target: CompareTarget, text: string) => void;
  clearTarget: (target: CompareTarget) => void;
  formatTarget: (target: CompareTarget) => void;
  minifyTarget: (target: CompareTarget) => void;
  sortKeysTarget: (target: CompareTarget) => void;
  applySortToEditors: () => void;
  loadFileForTarget: (target: CompareTarget, file: File) => Promise<void>;
  swapTargets: () => void;
}

function readFileWithReader(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file.'));
    reader.readAsText(file);
  });
}

function getPaneError(parsed: ParsedJsonState, paneError: string | null): string | null {
  if (paneError) return paneError;
  return parsed.status === 'invalid' ? parsed.error : null;
}

export function useJsonCompareState(): JsonCompareState {
  const [baselineText, setBaselineText] = useState('');
  const [comparisonText, setComparisonText] = useState('');
  const [baselineFilename, setBaselineFilename] = useState<string | null>(null);
  const [comparisonFilename, setComparisonFilename] = useState<string | null>(null);
  const [baselineActionError, setBaselineActionError] = useState<string | null>(null);
  const [comparisonActionError, setComparisonActionError] = useState<string | null>(null);
  const [arrayPath, setArrayPath] = useState<string | null>(null);
  const [sortField, setSortField] = useState('');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [matchByKey, setMatchByKey] = useState(true);
  const [ignoreKeyOrder, setIgnoreKeyOrder] = useState(true);
  const [filterMode, setFilterMode] = useState<CompareFilterMode>('all');

  const baselineParsed = useMemo(() => parseJsonInput(baselineText), [baselineText]);
  const comparisonParsed = useMemo(() => parseJsonInput(comparisonText), [comparisonText]);

  const arrayPaths = useMemo(() => {
    if (baselineParsed.status !== 'valid' || comparisonParsed.status !== 'valid') {
      return [];
    }
    return discoverWrapperArrayPaths(baselineParsed.value, comparisonParsed.value);
  }, [baselineParsed, comparisonParsed]);

  const effectiveArrayPath = useMemo(() => {
    if (!arrayPath || !arrayPaths.includes(arrayPath)) return null;
    return arrayPath;
  }, [arrayPath, arrayPaths]);

  const compareKeys = useMemo(() => {
    if (baselineParsed.status !== 'valid' || comparisonParsed.status !== 'valid') {
      return [];
    }
    const arrays = extractTargetArrays(
      baselineParsed.value,
      comparisonParsed.value,
      effectiveArrayPath,
    );
    if (!arrays) return [];
    return discoverCompareKeys(arrays.baselineArr, arrays.comparisonArr);
  }, [baselineParsed, comparisonParsed, effectiveArrayPath]);

  const effectiveSortField = useMemo(() => {
    if (!sortField || !compareKeys.includes(sortField)) return '';
    return sortField;
  }, [sortField, compareKeys]);

  const compareResult = useMemo(() => {
    if (baselineParsed.status !== 'valid' || comparisonParsed.status !== 'valid') {
      return null;
    }
    return compareJsonValues(baselineParsed.value, comparisonParsed.value, {
      arrayPath: effectiveArrayPath,
      sortField: effectiveSortField,
      sortDirection,
      matchByKey,
      ignoreKeyOrder,
    });
  }, [
    baselineParsed,
    comparisonParsed,
    effectiveArrayPath,
    effectiveSortField,
    sortDirection,
    matchByKey,
    ignoreKeyOrder,
  ]);

  const filteredRecords = useMemo(() => {
    if (!compareResult) return [];
    return filterComparedRecords(compareResult.records, filterMode);
  }, [compareResult, filterMode]);

  const setTextFor = (target: CompareTarget, nextText: string) => {
    if (target === 'baseline') setBaselineText(nextText);
    else setComparisonText(nextText);
  };

  const setFilenameFor = (target: CompareTarget, name: string | null) => {
    if (target === 'baseline') setBaselineFilename(name);
    else setComparisonFilename(name);
  };

  const setActionErrorFor = (target: CompareTarget, err: string | null) => {
    if (target === 'baseline') setBaselineActionError(err);
    else setComparisonActionError(err);
  };

  const updateText = (target: CompareTarget, text: string) => {
    setActionErrorFor(target, null);
    setTextFor(target, text);
  };

  const clearTarget = (target: CompareTarget) => {
    setActionErrorFor(target, null);
    setFilenameFor(target, null);
    setTextFor(target, '');
  };

  const transformTarget = (target: CompareTarget, fn: (raw: string) => string) => {
    const raw = target === 'baseline' ? baselineText : comparisonText;
    try {
      const next = fn(raw);
      setActionErrorFor(target, null);
      setTextFor(target, next);
    } catch (err: unknown) {
      setActionErrorFor(
        target,
        err instanceof Error ? err.message : 'Unable to transform JSON payload.',
      );
    }
  };

  const applySortToEditors = () => {
    if (!compareResult || compareResult.depthExceeded) return;
    setBaselineActionError(null);
    setComparisonActionError(null);
    setBaselineText(JSON.stringify(compareResult.sortedBaseline, null, 2));
    setComparisonText(JSON.stringify(compareResult.sortedComparison, null, 2));
  };

  const loadFileForTarget = async (target: CompareTarget, file: File) => {
    const validationError = validateJsonFile(file);
    if (validationError) {
      setActionErrorFor(target, validationError);
      return;
    }
    try {
      const content = await readFileWithReader(file);
      setActionErrorFor(target, null);
      setFilenameFor(target, file.name);
      setTextFor(target, content);
    } catch (err: unknown) {
      setActionErrorFor(
        target,
        err instanceof Error ? err.message : 'Unable to read JSON file.',
      );
    }
  };

  const swapTargets = () => {
    setBaselineText(comparisonText);
    setComparisonText(baselineText);
    setBaselineFilename(comparisonFilename);
    setComparisonFilename(baselineFilename);
    setBaselineActionError(comparisonActionError);
    setComparisonActionError(baselineActionError);
  };

  return {
    baselineText,
    comparisonText,
    baselineFilename,
    comparisonFilename,
    baselineParsed,
    comparisonParsed,
    baselineError: getPaneError(baselineParsed, baselineActionError),
    comparisonError: getPaneError(comparisonParsed, comparisonActionError),
    arrayPaths,
    arrayPath: effectiveArrayPath,
    compareKeys,
    sortField: effectiveSortField,
    sortDirection,
    matchByKey,
    ignoreKeyOrder,
    filterMode,
    compareResult,
    filteredRecords,
    setArrayPath,
    setSortField,
    setSortDirection,
    setMatchByKey,
    setIgnoreKeyOrder,
    setFilterMode,
    updateText,
    clearTarget,
    formatTarget: (target) => transformTarget(target, formatJsonText),
    minifyTarget: (target) => transformTarget(target, minifyJsonText),
    sortKeysTarget: (target) => transformTarget(target, sortJsonKeysText),
    applySortToEditors,
    loadFileForTarget,
    swapTargets,
  };
}
