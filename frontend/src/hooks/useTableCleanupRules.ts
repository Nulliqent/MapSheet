import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ColumnGarbageRule,
  MergedRegion,
  MergeFillRules,
  SelectedSourceTable,
  SheetPreview,
} from '../types/domain';
import { isUnsafePathSegment } from '../utils/jsonCompareSort';
import {
  buildCellPopoverState,
  computePopoverRuleInfo,
  createDefaultIgnoreRules,
  createDefaultMergeRules,
  evaluatePreviewRows,
  setManualRangesInRules,
  toggleColumnRuleInRules,
  toggleManualRowInRules,
  updateMergeOverrides,
} from '../utils/tableCleanup';
import type { CellPopoverState } from '../utils/tableCleanup';

export type { CellPopoverState };

interface UseTableCleanupRulesOptions {
  focusedTableId: string | null;
  focusedTable: SelectedSourceTable | null;
  preview: SheetPreview | null;
  mergedRegions: MergedRegion[];
  maxColumns: number;
  updateFocusedTable: (updater: (table: SelectedSourceTable) => SelectedSourceTable) => void;
  onHeaderRowChange: (nextRow: number) => void;
}

export function useTableCleanupRules({
  focusedTableId,
  focusedTable,
  preview,
  mergedRegions,
  maxColumns,
  updateFocusedTable,
  onHeaderRowChange,
}: UseTableCleanupRulesOptions) {
  const [showIgnoredInline, setShowIgnoredInline] = useState<boolean>(true);
  const [cellPopover, setCellPopover] = useState<CellPopoverState | null>(null);

  useEffect(() => {
    setCellPopover(null);
  }, [preview, focusedTableId]);

  const currentMergeRules = useMemo(
    () => focusedTable?.merge_rules ?? createDefaultMergeRules(),
    [focusedTable],
  );
  const currentIgnoreRules = useMemo(
    () => focusedTable?.ignore_rules ?? createDefaultIgnoreRules(),
    [focusedTable],
  );

  const handleClosePopover = useCallback(() => setCellPopover(null), []);

  const handleMergeRulesChange = useCallback(
    (nextRules: MergeFillRules) => {
      updateFocusedTable((t) => ({ ...t, merge_rules: nextRules }));
    },
    [updateFocusedTable],
  );

  const handleToggleManualRow = useCallback(
    (rowNumber: number) => {
      updateFocusedTable((t) => ({
        ...t,
        ignore_rules: toggleManualRowInRules(t.ignore_rules, rowNumber),
      }));
    },
    [updateFocusedTable],
  );

  const handleManualRangesChange = useCallback(
    (value: string) => {
      updateFocusedTable((t) => ({
        ...t,
        ignore_rules: setManualRangesInRules(t.ignore_rules, value),
      }));
    },
    [updateFocusedTable],
  );

  const handleToggleColumnRule = useCallback(
    (rule: ColumnGarbageRule) => {
      updateFocusedTable((t) => ({
        ...t,
        ignore_rules: toggleColumnRuleInRules(t.ignore_rules, rule),
      }));
    },
    [updateFocusedTable],
  );

  const handleRegionOverrideFromPopover = useCallback(
    (regionId: string, action: 'fill' | 'keep_blank' | 'ignore_row') => {
      if (!regionId || isUnsafePathSegment(regionId)) return;
      handleMergeRulesChange({
        ...currentMergeRules,
        region_overrides: updateMergeOverrides(currentMergeRules.region_overrides, regionId, action),
      });
    },
    [currentMergeRules, handleMergeRulesChange],
  );

  const handleCellActivate = useCallback(
    (
      cellEl: HTMLElement,
      rowNumber: number,
      colIdx: number,
      effectiveValue: unknown,
      region: MergedRegion | null,
    ) => {
      if (!preview) return;
      if (rowNumber <= preview.header_row) {
        onHeaderRowChange(rowNumber);
        return;
      }
      if (!focusedTable) return;
      setCellPopover(
        buildCellPopoverState(
          cellEl.getBoundingClientRect(),
          { width: window.innerWidth, height: window.innerHeight },
          rowNumber,
          colIdx,
          preview.headers,
          effectiveValue,
          region,
        ),
      );
    },
    [focusedTable, onHeaderRowChange, preview],
  );

  const evaluatedRows = useMemo(
    () =>
      preview
        ? evaluatePreviewRows({
            rawRows: preview.raw_rows,
            headerRow: preview.header_row,
            headers: preview.headers,
            mergedRegions,
            mergeRules: currentMergeRules,
            ignoreRules: currentIgnoreRules,
            maxColumns,
          })
        : [],
    [preview, mergedRegions, currentMergeRules, currentIgnoreRules, maxColumns],
  );

  const ignoredRowsOnPage = useMemo(() => evaluatedRows.filter((r) => r.ignored), [evaluatedRows]);
  const visibleGridRows = useMemo(
    () => (showIgnoredInline ? evaluatedRows : evaluatedRows.filter((r) => !r.ignored)),
    [evaluatedRows, showIgnoredInline],
  );

  const popoverRuleInfo = useMemo(
    () =>
      cellPopover && preview
        ? computePopoverRuleInfo(
            cellPopover.columnHeader,
            cellPopover.colIdx,
            cellPopover.rawValue,
            preview.header_row,
            evaluatedRows,
            currentIgnoreRules.column_rules,
          )
        : null,
    [cellPopover, preview, evaluatedRows, currentIgnoreRules.column_rules],
  );

  return useMemo(
    () => ({
      showIgnoredInline,
      setShowIgnoredInline,
      cellPopover,
      currentMergeRules,
      currentIgnoreRules,
      evaluatedRows,
      ignoredRowsOnPage,
      visibleGridRows,
      popoverRuleInfo,
      handleClosePopover,
      handleMergeRulesChange,
      handleToggleManualRow,
      handleManualRangesChange,
      handleToggleColumnRule,
      handleRegionOverrideFromPopover,
      handleCellActivate,
    }),
    [
      showIgnoredInline,
      setShowIgnoredInline,
      cellPopover,
      currentMergeRules,
      currentIgnoreRules,
      evaluatedRows,
      ignoredRowsOnPage,
      visibleGridRows,
      popoverRuleInfo,
      handleClosePopover,
      handleMergeRulesChange,
      handleToggleManualRow,
      handleManualRangesChange,
      handleToggleColumnRule,
      handleRegionOverrideFromPopover,
      handleCellActivate,
    ],
  );
}
