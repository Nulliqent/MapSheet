import { useCallback, useMemo, useState } from 'react';
import type {
  CompareFilterMode,
  CompareResultsViewMode,
  CompareTarget,
  JsonCompareControlsSlice,
  JsonCompareEditorsSlice,
  JsonCompareResultsSlice,
  SortDirection,
} from '../types/jsonCompare';
import { useJsonCompareDerived } from './useJsonCompareDerived';
import { useJsonCompareEditors } from './useJsonCompareEditors';
import { useJsonCompareExports } from './useJsonCompareExports';

export interface JsonCompareState {
  hasBaselineData: boolean;
  loadPayloadForTarget: (
    target: CompareTarget,
    text: string,
    filename?: string | null,
  ) => void;
  controls: JsonCompareControlsSlice;
  editors: JsonCompareEditorsSlice;
  results: JsonCompareResultsSlice;
}

export function useJsonCompareState(): JsonCompareState {
  const {
    baseline: baselinePane,
    comparison: comparisonPane,
    updateText,
    loadPayloadForTarget: setEditorPayloadForTarget,
    clearTarget,
    formatTarget,
    minifyTarget,
    sortKeysTarget,
    applySortedToEditors,
    loadFileForTarget,
    swapTargets,
  } = useJsonCompareEditors();
  const [arrayPath, setArrayPathState] = useState<string | null>(null);
  const [sortField, setSortFieldState] = useState('');
  const [sortDirection, setSortDirectionState] = useState<SortDirection>('asc');
  const [matchByKey, setMatchByKeyState] = useState(true);
  const [ignoreKeyOrder, setIgnoreKeyOrderState] = useState(true);
  const [filterMode, setFilterModeState] = useState<CompareFilterMode>('all');
  const [resultsView, setResultsView] = useState<CompareResultsViewMode>('table');
  const [pageState, setPageState] = useState(1);

  const {
    baselineParsed,
    comparisonParsed,
    baselineError,
    comparisonError,
    arrayPaths,
    arrayPath: derivedArrayPath,
    compareKeys,
    sortField: derivedSortField,
    compareOptions,
    compareResult,
    pagination,
    sortedBaselineText,
    sortedBaselineTruncated,
    sortedBaselineError,
    sortedComparisonText,
    sortedComparisonTruncated,
    sortedComparisonError,
  } = useJsonCompareDerived({
    baselineText: baselinePane.text,
    comparisonText: comparisonPane.text,
    baselineActionError: baselinePane.actionError,
    comparisonActionError: comparisonPane.actionError,
    arrayPath,
    sortField,
    sortDirection,
    matchByKey,
    ignoreKeyOrder,
    filterMode,
    resultsView,
    pageState,
  });

  const {
    copiedReport,
    exportError,
    clearExportFeedback,
    copyDiffReport,
    downloadDiffReport,
    downloadSortedBaseline,
    downloadSortedComparison,
  } = useJsonCompareExports({
    compareResult,
    compareOptions,
    baselineFilename: baselinePane.filename,
    comparisonFilename: comparisonPane.filename,
  });

  const resetComparisonViewCursor = useCallback(() => {
    setPageState(1);
    clearExportFeedback();
  }, [clearExportFeedback]);

  const totalPages = pagination.totalPages;
  const setPage = useCallback(
    (nextPage: number) => {
      setPageState(Math.min(Math.max(1, nextPage), totalPages));
    },
    [totalPages],
  );

  const loadPayloadForTarget = useCallback(
    (target: CompareTarget, text: string, filename: string | null = null) => {
      setEditorPayloadForTarget(target, text, filename);
      resetComparisonViewCursor();
    },
    [setEditorPayloadForTarget, resetComparisonViewCursor],
  );

  const controls: JsonCompareControlsSlice = useMemo(
    () => ({
      arrayPaths,
      arrayPath: derivedArrayPath,
      compareKeys,
      sortField: derivedSortField,
      sortDirection,
      matchByKey,
      ignoreKeyOrder,
      canApplySort: Boolean(compareResult && !compareResult.depthExceeded),
      onArrayPathChange: (path) => {
        setArrayPathState(path);
        resetComparisonViewCursor();
      },
      onSortFieldChange: (field) => {
        setSortFieldState(field);
        resetComparisonViewCursor();
      },
      onSortDirectionChange: (dir) => {
        setSortDirectionState(dir);
        resetComparisonViewCursor();
      },
      onMatchByKeyChange: (match) => {
        setMatchByKeyState(match);
        resetComparisonViewCursor();
      },
      onToggleIgnoreKeyOrder: (ignore) => {
        setIgnoreKeyOrderState(ignore);
        resetComparisonViewCursor();
      },
      onApplySortToEditors: () => {
        if (applySortedToEditors(compareResult)) {
          resetComparisonViewCursor();
        }
      },
      onSwapTargets: () => {
        swapTargets();
        resetComparisonViewCursor();
      },
    }),
    [
      arrayPaths,
      derivedArrayPath,
      compareKeys,
      derivedSortField,
      compareResult,
      sortDirection,
      matchByKey,
      ignoreKeyOrder,
      applySortedToEditors,
      swapTargets,
      resetComparisonViewCursor,
    ],
  );

  const editors: JsonCompareEditorsSlice = useMemo(
    () => ({
      baseline: {
        text: baselinePane.text,
        filename: baselinePane.filename,
        parsed: baselineParsed,
        error: baselineError,
      },
      comparison: {
        text: comparisonPane.text,
        filename: comparisonPane.filename,
        parsed: comparisonParsed,
        error: comparisonError,
      },
      onUpdateText: (target, text) => {
        updateText(target, text);
        resetComparisonViewCursor();
      },
      onLoadFile: (target, file) => {
        void loadFileForTarget(target, file).then((loaded) => {
          if (loaded) resetComparisonViewCursor();
        });
      },
      onFormat: (target) => {
        if (formatTarget(target)) resetComparisonViewCursor();
      },
      onMinify: (target) => {
        if (minifyTarget(target)) resetComparisonViewCursor();
      },
      onSortKeys: (target) => {
        if (sortKeysTarget(target)) resetComparisonViewCursor();
      },
      onClear: (target) => {
        clearTarget(target);
        resetComparisonViewCursor();
      },
    }),
    [
      baselinePane.text,
      baselinePane.filename,
      comparisonPane.text,
      comparisonPane.filename,
      baselineParsed,
      baselineError,
      comparisonParsed,
      comparisonError,
      updateText,
      loadFileForTarget,
      formatTarget,
      minifyTarget,
      sortKeysTarget,
      clearTarget,
      resetComparisonViewCursor,
    ],
  );

  const results: JsonCompareResultsSlice = useMemo(
    () => ({
      compareResult,
      filterMode,
      resultsView,
      sortedBaselineText,
      sortedComparisonText,
      sortedBaselineTruncated,
      sortedComparisonTruncated,
      sortedBaselineError,
      sortedComparisonError,
      pagedRecords: pagination.pagedRecords,
      page: pagination.page,
      totalPages: pagination.totalPages,
      startRow: pagination.startRow,
      endRow: pagination.endRow,
      totalFilteredRows: pagination.totalRows,
      copiedReport,
      exportError,
      onFilterModeChange: (mode) => {
        setFilterModeState(mode);
        resetComparisonViewCursor();
      },
      onResultsViewChange: setResultsView,
      onPageChange: setPage,
      onCopyDiffReport: () => {
        void copyDiffReport();
      },
      onDownloadDiffReport: downloadDiffReport,
      onDownloadSortedBaseline: downloadSortedBaseline,
      onDownloadSortedComparison: downloadSortedComparison,
    }),
    [
      compareResult,
      sortedBaselineText,
      sortedComparisonText,
      sortedBaselineTruncated,
      sortedComparisonTruncated,
      sortedBaselineError,
      sortedComparisonError,
      pagination,
      filterMode,
      resultsView,
      copiedReport,
      exportError,
      copyDiffReport,
      downloadDiffReport,
      downloadSortedBaseline,
      downloadSortedComparison,
      resetComparisonViewCursor,
      setPage,
    ],
  );

  const hasBaselineData = baselinePane.text.trim().length > 0;

  return useMemo(
    () => ({
      hasBaselineData,
      loadPayloadForTarget,
      controls,
      editors,
      results,
    }),
    [hasBaselineData, loadPayloadForTarget, controls, editors, results],
  );
}
