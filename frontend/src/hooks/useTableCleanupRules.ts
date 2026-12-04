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
  computePopoverRuleInfo,
  createDefaultIgnoreRules,
  createDefaultMergeRules,
  evaluatePreviewRows,
  ruleEquals,
  updateMergeOverrides,
} from '../utils/tableCleanup';

export interface CellPopoverState {
  rowNumber: number;
  colIdx: number;
  columnHeader: string;
  rawValue: unknown;
  region: MergedRegion | null;
  top: number;
  left: number;
}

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
      updateFocusedTable((t) => {
        const rules = t.ignore_rules ?? createDefaultIgnoreRules();
        const exists = rules.manual_rows.includes(rowNumber);
        const nextManual = exists
          ? rules.manual_rows.filter((r) => r !== rowNumber)
          : [...rules.manual_rows, rowNumber].sort((a, b) => a - b);
        return { ...t, ignore_rules: { ...rules, manual_rows: nextManual } };
      });
    },
    [updateFocusedTable],
  );

  const handleManualRangesChange = useCallback(
    (value: string) => {
      updateFocusedTable((t) => {
        const rules = t.ignore_rules ?? createDefaultIgnoreRules();
        return { ...t, ignore_rules: { ...rules, manual_ranges: value } };
      });
    },
    [updateFocusedTable],
  );

  const handleToggleColumnRule = useCallback(
    (rule: ColumnGarbageRule) => {
      updateFocusedTable((t) => {
        const rules = t.ignore_rules ?? createDefaultIgnoreRules();
        const exists = rules.column_rules.some((r) => ruleEquals(r, rule));
        const nextColumnRules = exists
          ? rules.column_rules.filter((r) => !ruleEquals(r, rule))
          : [...rules.column_rules, rule];
        return { ...t, ignore_rules: { ...rules, column_rules: nextColumnRules } };
      });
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
      const rect = cellEl.getBoundingClientRect();
      const clampedLeft = Math.min(
        Math.max(12, rect.left),
        Math.max(12, window.innerWidth - 296),
      );
      const clampedTop = Math.min(rect.bottom + 6, Math.max(12, window.innerHeight - 230));
      setCellPopover({
        rowNumber,
        colIdx,
        columnHeader: preview.headers[colIdx] ?? `Column ${colIdx + 1}`,
        rawValue: effectiveValue,
        region,
        top: clampedTop,
        left: clampedLeft,
      });
    },
    [focusedTable, onHeaderRowChange, preview],
  );

  const evaluatedRows = useMemo(() => {
    if (!preview) return [];
    return evaluatePreviewRows({
      rawRows: preview.raw_rows,
      headerRow: preview.header_row,
      headers: preview.headers,
      mergedRegions,
      mergeRules: currentMergeRules,
      ignoreRules: currentIgnoreRules,
      maxColumns,
    });
  }, [preview, mergedRegions, currentMergeRules, currentIgnoreRules, maxColumns]);

  const ignoredRowsOnPage = useMemo(() => evaluatedRows.filter((r) => r.ignored), [evaluatedRows]);
  const visibleGridRows = useMemo(
    () => (showIgnoredInline ? evaluatedRows : evaluatedRows.filter((r) => !r.ignored)),
    [evaluatedRows, showIgnoredInline],
  );

  const popoverRuleInfo = useMemo(() => {
    if (!cellPopover || !preview) return null;
    return computePopoverRuleInfo(
      cellPopover.columnHeader,
      cellPopover.colIdx,
      cellPopover.rawValue,
      preview.header_row,
      evaluatedRows,
      currentIgnoreRules.column_rules,
    );
  }, [cellPopover, preview, evaluatedRows, currentIgnoreRules.column_rules]);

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
