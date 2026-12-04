import { useMemo } from 'react';
import type {
  CompareFilterMode,
  CompareOptions,
  CompareResult,
  CompareResultsViewMode,
  ParsedJsonState,
  SortDirection,
} from '../types/jsonCompare';
import {
  compareJsonValues,
  discoverCompareKeys,
  discoverWrapperArrayPaths,
  extractTargetArrays,
  filterComparedRecords,
  parseJsonInput,
} from '../utils/jsonCompare';
import {
  paginateDiffRecords,
  serializeSortedPayloadPreview,
} from '../utils/jsonCompareExport';
import type { SerializedPreviewResult } from '../utils/jsonCompareExport';

export interface CompareContextInputs {
  arrayPath: string | null;
  sortField: string;
  sortDirection: SortDirection;
  matchByKey: boolean;
  ignoreKeyOrder: boolean;
}

export interface DerivedCompareContext {
  arrayPaths: string[];
  arrayPath: string | null;
  compareKeys: string[];
  sortField: string;
  compareOptions: CompareOptions;
  compareResult: CompareResult | null;
}

export function getPaneError(parsed: ParsedJsonState, paneError: string | null): string | null {
  if (paneError) return paneError;
  return parsed.status === 'invalid' ? parsed.error : null;
}

export function deriveCompareContext(
  baselineParsed: ParsedJsonState,
  comparisonParsed: ParsedJsonState,
  inputs: CompareContextInputs,
): DerivedCompareContext {
  if (baselineParsed.status !== 'valid' || comparisonParsed.status !== 'valid') {
    return {
      arrayPaths: [],
      arrayPath: null,
      compareKeys: [],
      sortField: '',
      compareOptions: {
        arrayPath: null,
        sortField: '',
        sortDirection: inputs.sortDirection,
        matchByKey: inputs.matchByKey,
        ignoreKeyOrder: inputs.ignoreKeyOrder,
      },
      compareResult: null,
    };
  }

  const arrayPaths = discoverWrapperArrayPaths(baselineParsed.value, comparisonParsed.value);
  const effectiveArrayPath =
    inputs.arrayPath && arrayPaths.includes(inputs.arrayPath) ? inputs.arrayPath : null;

  const arrays = extractTargetArrays(
    baselineParsed.value,
    comparisonParsed.value,
    effectiveArrayPath,
  );
  const compareKeys = arrays ? discoverCompareKeys(arrays.baselineArr, arrays.comparisonArr) : [];
  const effectiveSortField =
    inputs.sortField && compareKeys.includes(inputs.sortField) ? inputs.sortField : '';

  const compareOptions: CompareOptions = {
    arrayPath: effectiveArrayPath,
    sortField: effectiveSortField,
    sortDirection: inputs.sortDirection,
    matchByKey: inputs.matchByKey,
    ignoreKeyOrder: inputs.ignoreKeyOrder,
  };

  return {
    arrayPaths,
    arrayPath: effectiveArrayPath,
    compareKeys,
    sortField: effectiveSortField,
    compareOptions,
    compareResult: compareJsonValues(baselineParsed.value, comparisonParsed.value, compareOptions),
  };
}

interface UseJsonCompareDerivedOptions extends CompareContextInputs {
  baselineText: string;
  comparisonText: string;
  baselineActionError: string | null;
  comparisonActionError: string | null;
  filterMode: CompareFilterMode;
  resultsView: CompareResultsViewMode;
  pageState: number;
}

const EMPTY_SERIALIZED_PREVIEW: SerializedPreviewResult = { text: '', error: null };

export function useJsonCompareDerived({
  baselineText,
  comparisonText,
  baselineActionError,
  comparisonActionError,
  arrayPath,
  sortField,
  sortDirection,
  matchByKey,
  ignoreKeyOrder,
  filterMode,
  resultsView,
  pageState,
}: UseJsonCompareDerivedOptions) {
  const baselineParsed = useMemo(() => parseJsonInput(baselineText), [baselineText]);
  const comparisonParsed = useMemo(() => parseJsonInput(comparisonText), [comparisonText]);

  const context = useMemo(
    () =>
      deriveCompareContext(baselineParsed, comparisonParsed, {
        arrayPath,
        sortField,
        sortDirection,
        matchByKey,
        ignoreKeyOrder,
      }),
    [baselineParsed, comparisonParsed, arrayPath, sortField, sortDirection, matchByKey, ignoreKeyOrder],
  );

  const filteredRecords = useMemo(() => {
    if (!context.compareResult) return [];
    return filterComparedRecords(context.compareResult.records, filterMode);
  }, [context.compareResult, filterMode]);

  const pagination = useMemo(
    () => paginateDiffRecords(filteredRecords, pageState),
    [filteredRecords, pageState],
  );

  const sortedBaselinePreview = useMemo(
    () =>
      context.compareResult && resultsView === 'json'
        ? serializeSortedPayloadPreview(context.compareResult.sortedBaseline)
        : EMPTY_SERIALIZED_PREVIEW,
    [context.compareResult, resultsView],
  );

  const sortedComparisonPreview = useMemo(
    () =>
      context.compareResult && resultsView === 'json'
        ? serializeSortedPayloadPreview(context.compareResult.sortedComparison)
        : EMPTY_SERIALIZED_PREVIEW,
    [context.compareResult, resultsView],
  );

  return {
    baselineParsed,
    comparisonParsed,
    baselineError: getPaneError(baselineParsed, baselineActionError),
    comparisonError: getPaneError(comparisonParsed, comparisonActionError),
    ...context,
    pagination,
    sortedBaselineText: sortedBaselinePreview.text,
    sortedBaselineError: sortedBaselinePreview.error,
    sortedComparisonText: sortedComparisonPreview.text,
    sortedComparisonError: sortedComparisonPreview.error,
  };
}
