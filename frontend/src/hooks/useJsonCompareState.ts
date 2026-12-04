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
  const editorsState = useJsonCompareEditors();
  const [arrayPath, setArrayPathState] = useState<string | null>(null);
  const [sortField, setSortFieldState] = useState('');
  const [sortDirection, setSortDirectionState] = useState<SortDirection>('asc');
  const [matchByKey, setMatchByKeyState] = useState(true);
  const [ignoreKeyOrder, setIgnoreKeyOrderState] = useState(true);
  const [filterMode, setFilterModeState] = useState<CompareFilterMode>('all');
  const [resultsView, setResultsView] = useState<CompareResultsViewMode>('table');
  const [pageState, setPageState] = useState(1);

  const derived = useJsonCompareDerived({
    baselineText: editorsState.baseline.text,
    comparisonText: editorsState.comparison.text,
    baselineActionError: editorsState.baseline.actionError,
    comparisonActionError: editorsState.comparison.actionError,
    arrayPath,
    sortField,
    sortDirection,
    matchByKey,
    ignoreKeyOrder,
    filterMode,
    resultsView,
    pageState,
  });

  const exportsState = useJsonCompareExports({
    compareResult: derived.compareResult,
    compareOptions: derived.compareOptions,
    baselineFilename: editorsState.baseline.filename,
    comparisonFilename: editorsState.comparison.filename,
  });

  const clearExportFeedback = exportsState.clearExportFeedback;
  const resetComparisonViewCursor = useCallback(() => {
    setPageState(1);
    clearExportFeedback();
  }, [clearExportFeedback]);

  const setPage = useCallback(
    (nextPage: number) => {
      setPageState(Math.min(Math.max(1, nextPage), derived.pagination.totalPages));
    },
    [derived.pagination.totalPages],
  );

  const loadPayloadForTarget = useCallback(
    (target: CompareTarget, text: string, filename: string | null = null) => {
      editorsState.loadPayloadForTarget(target, text, filename);
      resetComparisonViewCursor();
    },
    [editorsState, resetComparisonViewCursor],
  );

  const controls: JsonCompareControlsSlice = useMemo(
    () => ({
      arrayPaths: derived.arrayPaths,
      arrayPath: derived.arrayPath,
      compareKeys: derived.compareKeys,
      sortField: derived.sortField,
      sortDirection,
      matchByKey,
      ignoreKeyOrder,
      canApplySort: Boolean(derived.compareResult && !derived.compareResult.depthExceeded),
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
        if (editorsState.applySortedToEditors(derived.compareResult)) {
          resetComparisonViewCursor();
        }
      },
      onSwapTargets: () => {
        editorsState.swapTargets();
        resetComparisonViewCursor();
      },
    }),
    [
      derived.arrayPaths,
      derived.arrayPath,
      derived.compareKeys,
      derived.sortField,
      derived.compareResult,
      sortDirection,
      matchByKey,
      ignoreKeyOrder,
      editorsState,
      resetComparisonViewCursor,
    ],
  );

  const editors: JsonCompareEditorsSlice = useMemo(
    () => ({
      baseline: {
        text: editorsState.baseline.text,
        filename: editorsState.baseline.filename,
        parsed: derived.baselineParsed,
        error: derived.baselineError,
      },
      comparison: {
        text: editorsState.comparison.text,
        filename: editorsState.comparison.filename,
        parsed: derived.comparisonParsed,
        error: derived.comparisonError,
      },
      onUpdateText: (target, text) => {
        editorsState.updateText(target, text);
        resetComparisonViewCursor();
      },
      onLoadFile: (target, file) => {
        void editorsState.loadFileForTarget(target, file).then((loaded) => {
          if (loaded) resetComparisonViewCursor();
        });
      },
      onFormat: (target) => {
        if (editorsState.formatTarget(target)) resetComparisonViewCursor();
      },
      onMinify: (target) => {
        if (editorsState.minifyTarget(target)) resetComparisonViewCursor();
      },
      onSortKeys: (target) => {
        if (editorsState.sortKeysTarget(target)) resetComparisonViewCursor();
      },
      onClear: (target) => {
        editorsState.clearTarget(target);
        resetComparisonViewCursor();
      },
    }),
    [
      editorsState,
      derived.baselineParsed,
      derived.baselineError,
      derived.comparisonParsed,
      derived.comparisonError,
      resetComparisonViewCursor,
    ],
  );

  const results: JsonCompareResultsSlice = useMemo(
    () => ({
      compareResult: derived.compareResult,
      filterMode,
      resultsView,
      sortedBaselineText: derived.sortedBaselineText,
      sortedComparisonText: derived.sortedComparisonText,
      sortedBaselineError: derived.sortedBaselineError,
      sortedComparisonError: derived.sortedComparisonError,
      pagedRecords: derived.pagination.pagedRecords,
      page: derived.pagination.page,
      totalPages: derived.pagination.totalPages,
      startRow: derived.pagination.startRow,
      endRow: derived.pagination.endRow,
      totalFilteredRows: derived.pagination.totalRows,
      copiedReport: exportsState.copiedReport,
      exportError: exportsState.exportError,
      onFilterModeChange: (mode) => {
        setFilterModeState(mode);
        resetComparisonViewCursor();
      },
      onResultsViewChange: setResultsView,
      onPageChange: setPage,
      onCopyDiffReport: () => {
        void exportsState.copyDiffReport();
      },
      onDownloadDiffReport: exportsState.downloadDiffReport,
      onDownloadSortedBaseline: exportsState.downloadSortedBaseline,
      onDownloadSortedComparison: exportsState.downloadSortedComparison,
    }),
    [
      derived.compareResult,
      derived.sortedBaselineText,
      derived.sortedComparisonText,
      derived.sortedBaselineError,
      derived.sortedComparisonError,
      derived.pagination,
      filterMode,
      resultsView,
      exportsState,
      resetComparisonViewCursor,
      setPage,
    ],
  );

  return {
    hasBaselineData: editorsState.baseline.text.trim().length > 0,
    loadPayloadForTarget,
    controls,
    editors,
    results,
  };
}
