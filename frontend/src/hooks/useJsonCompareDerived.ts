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
  MAX_JSON_DEPTH,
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

const EMPTY_SERIALIZED_PREVIEW: SerializedPreviewResult = {
  text: '',
  truncated: false,
  error: null,
};

const DEPTH_EXCEEDED_PREVIEW: SerializedPreviewResult = {
  text: '',
  truncated: false,
  error: `Sorted JSON preview unavailable: maximum nesting depth of ${MAX_JSON_DEPTH} levels exceeded.`,
};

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

  const sortedBaselinePreview = useMemo(() => {
    if (!context.compareResult || resultsView !== 'json') return EMPTY_SERIALIZED_PREVIEW;
    if (context.compareResult.depthExceeded) return DEPTH_EXCEEDED_PREVIEW;
    return serializeSortedPayloadPreview(context.compareResult.sortedBaseline);
  }, [context.compareResult, resultsView]);

  const sortedComparisonPreview = useMemo(() => {
    if (!context.compareResult || resultsView !== 'json') return EMPTY_SERIALIZED_PREVIEW;
    if (context.compareResult.depthExceeded) return DEPTH_EXCEEDED_PREVIEW;
    return serializeSortedPayloadPreview(context.compareResult.sortedComparison);
  }, [context.compareResult, resultsView]);

  const baselineError = useMemo(
    () => getPaneError(baselineParsed, baselineActionError),
    [baselineParsed, baselineActionError],
  );
  const comparisonError = useMemo(
    () => getPaneError(comparisonParsed, comparisonActionError),
    [comparisonParsed, comparisonActionError],
  );

  return useMemo(
    () => ({
      baselineParsed,
      comparisonParsed,
      baselineError,
      comparisonError,
      ...context,
      pagination,
      sortedBaselineText: sortedBaselinePreview.text,
      sortedBaselineTruncated: sortedBaselinePreview.truncated,
      sortedBaselineError: sortedBaselinePreview.error,
      sortedComparisonText: sortedComparisonPreview.text,
      sortedComparisonTruncated: sortedComparisonPreview.truncated,
      sortedComparisonError: sortedComparisonPreview.error,
    }),
    [
      baselineParsed,
      comparisonParsed,
      baselineError,
      comparisonError,
      context,
      pagination,
      sortedBaselinePreview,
      sortedComparisonPreview,
    ],
  );
}
