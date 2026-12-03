import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient } from '../api/client';
import type {
  ColumnGarbageRule,
  MergedRegion,
  MergeFillRules,
  ProfileMatchResult,
  SelectedSourceTable,
  SheetPreview,
  UploadedSourceFile,
} from '../types/domain';
import {
  computePopoverRuleInfo,
  createDefaultIgnoreRules,
  createDefaultMergeRules,
  evaluatePreviewRows,
  ruleEquals,
} from '../utils/tableCleanup';

export interface FocusedSheet {
  upload_id: string;
  filename: string;
  sheet: string;
}

export interface CellPopoverState {
  rowNumber: number;
  colIdx: number;
  columnHeader: string;
  rawValue: unknown;
  region: MergedRegion | null;
  top: number;
  left: number;
}

export interface ProfileRulesNotice {
  profileName: string;
  ruleCount: number;
}

export const PREVIEW_PAGE_SIZE = 50;

export function makeTableId(uploadId: string, sheet: string): string {
  return `${uploadId}::${sheet}`;
}

function getInitialFocus(
  selectedTables: SelectedSourceTable[],
  uploadedFiles: UploadedSourceFile[],
): FocusedSheet | null {
  if (selectedTables.length > 0) {
    return {
      upload_id: selectedTables[0].upload_id,
      filename: selectedTables[0].filename,
      sheet: selectedTables[0].sheet,
    };
  }
  if (uploadedFiles.length > 0 && uploadedFiles[0].sheets.length > 0) {
    return {
      upload_id: uploadedFiles[0].upload_id,
      filename: uploadedFiles[0].filename,
      sheet: uploadedFiles[0].sheets[0].name,
    };
  }
  return null;
}

function mergeColumnRules(
  existingRules: ColumnGarbageRule[],
  incomingRules: ColumnGarbageRule[],
): ColumnGarbageRule[] {
  const merged = [...existingRules];
  for (const rule of incomingRules) {
    if (!merged.some((r) => ruleEquals(r, rule))) {
      merged.push(rule);
    }
  }
  return merged;
}

interface UseUploadTablesStateOptions {
  selectedSchemaId?: string | null;
  uploadedFiles: UploadedSourceFile[];
  selectedTables: SelectedSourceTable[];
  onUploadedFilesChange: (next: UploadedSourceFile[]) => void;
  onSelectedTablesChange: (next: SelectedSourceTable[]) => void;
}

export function useUploadTablesState({
  selectedSchemaId,
  uploadedFiles,
  selectedTables,
  onUploadedFilesChange,
  onSelectedTablesChange,
}: UseUploadTablesStateOptions) {
  const [focused, setFocused] = useState<FocusedSheet | null>(() =>
    getInitialFocus(selectedTables, uploadedFiles),
  );
  const [preview, setPreview] = useState<SheetPreview | null>(null);
  const [headerRowInput, setHeaderRowInput] = useState<string>('1');
  const [page, setPage] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<'grid' | 'ignored'>('grid');
  const [showIgnoredInline, setShowIgnoredInline] = useState<boolean>(true);
  const [cellPopover, setCellPopover] = useState<CellPopoverState | null>(null);
  const [matchedProfile, setMatchedProfile] = useState<ProfileMatchResult | null>(null);
  const [profileRulesNotice, setProfileRulesNotice] = useState<ProfileRulesNotice | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedTablesRef = useRef(selectedTables);
  selectedTablesRef.current = selectedTables;
  const appliedProfileTablesRef = useRef<Set<string>>(new Set());
  const loadedSheetKeyRef = useRef<string | null>(null);

  const focusedTableId = focused ? makeTableId(focused.upload_id, focused.sheet) : null;
  const focusedTable = useMemo(
    () => selectedTables.find((t) => t.id === focusedTableId) ?? null,
    [selectedTables, focusedTableId],
  );
  const currentMergeRules = useMemo(
    () => focusedTable?.merge_rules ?? createDefaultMergeRules(),
    [focusedTable],
  );
  const currentIgnoreRules = useMemo(
    () => focusedTable?.ignore_rules ?? createDefaultIgnoreRules(),
    [focusedTable],
  );

  const updateFocusedTable = useCallback(
    (updater: (table: SelectedSourceTable) => SelectedSourceTable) => {
      if (!focusedTableId) return;
      const current = selectedTablesRef.current;
      if (!current.some((t) => t.id === focusedTableId)) return;
      const next = current.map((t) => (t.id === focusedTableId ? updater(t) : t));
      selectedTablesRef.current = next;
      onSelectedTablesChange(next);
    },
    [focusedTableId, onSelectedTablesChange],
  );

  const handleClosePopover = useCallback(() => setCellPopover(null), []);

  const loadPreview = useCallback(
    async (
      target: FocusedSheet,
      headerRow: number,
      targetPage = 1,
      syncSelection?: SelectedSourceTable[],
    ) => {
      setLoadingPreview(true);
      setError(null);
      setCellPopover(null);
      try {
        const data =
          targetPage === 1
            ? await apiClient.previewSheet(target.upload_id, target.sheet, headerRow)
            : await apiClient.previewSheet(
                target.upload_id,
                target.sheet,
                headerRow,
                targetPage,
                PREVIEW_PAGE_SIZE,
              );
        loadedSheetKeyRef.current = makeTableId(target.upload_id, target.sheet);
        setPreview(data);
        setHeaderRowInput(String(data.header_row));
        setPage(data.page ?? targetPage);

        const tableId = makeTableId(target.upload_id, target.sheet);
        const currentSelected = syncSelection ?? selectedTablesRef.current;
        if (currentSelected.some((t) => t.id === tableId)) {
          const updated = currentSelected.map((t) =>
            t.id === tableId
              ? {
                  ...t,
                  header_row: data.header_row,
                  headers: data.headers,
                  total_rows: data.total_rows,
                  merged_regions: data.merged_regions ?? [],
                  merge_rules: t.merge_rules ?? createDefaultMergeRules(),
                  ignore_rules: t.ignore_rules ?? createDefaultIgnoreRules(),
                }
              : t,
          );
          selectedTablesRef.current = updated;
          onSelectedTablesChange(updated);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load Source Table preview.');
      } finally {
        setLoadingPreview(false);
      }
    },
    [onSelectedTablesChange],
  );

  const focusedUploadId = focused?.upload_id ?? null;
  const focusedFilename = focused?.filename ?? null;
  const focusedSheet = focused?.sheet ?? null;

  useEffect(() => {
    if (!focusedUploadId || !focusedFilename || !focusedSheet) {
      loadedSheetKeyRef.current = null;
      setPreview(null);
      return;
    }
    const targetKey = makeTableId(focusedUploadId, focusedSheet);
    if (loadedSheetKeyRef.current === targetKey) return;

    const existing = selectedTablesRef.current.find((t) => t.id === targetKey);
    const row = existing?.header_row ?? 1;
    setHeaderRowInput(String(row));
    setPage(1);
    setActiveTab('grid');
    setMatchedProfile(null);
    setProfileRulesNotice(null);
    void loadPreview(
      { upload_id: focusedUploadId, filename: focusedFilename, sheet: focusedSheet },
      row,
      1,
    );
  }, [focusedUploadId, focusedFilename, focusedSheet, loadPreview]);

  const isFocusedTableSelected = Boolean(focusedTable);
  const previewHeaders = preview?.headers ?? null;

  useEffect(() => {
    if (
      !selectedSchemaId ||
      !focusedTableId ||
      !previewHeaders ||
      previewHeaders.length === 0 ||
      typeof apiClient.matchProfiles !== 'function'
    ) {
      setMatchedProfile(null);
      return;
    }
    let active = true;
    apiClient
      .matchProfiles(selectedSchemaId, previewHeaders)
      .then((matches) => {
        if (!active) return;
        const best = matches[0] ?? null;
        setMatchedProfile(best);
        if (!best || !isFocusedTableSelected) return;

        const key = `${focusedTableId}::${best.profile.id}`;
        if (appliedProfileTablesRef.current.has(key)) return;

        const savedIgnoreRules = best.profile.column_ignore_rules ?? [];
        if (savedIgnoreRules.length === 0) return;

        appliedProfileTablesRef.current.add(key);
        updateFocusedTable((t) => {
          const existing = t.ignore_rules ?? createDefaultIgnoreRules();
          return {
            ...t,
            ignore_rules: {
              ...existing,
              column_rules: mergeColumnRules(existing.column_rules, savedIgnoreRules),
            },
          };
        });
        setProfileRulesNotice({
          profileName: best.profile.name,
          ruleCount: savedIgnoreRules.length,
        });
      })
      .catch(() => {
        // Non-blocking: profile auto-match is optional in Step 2
      });
    return () => {
      active = false;
    };
  }, [selectedSchemaId, focusedTableId, isFocusedTableSelected, previewHeaders, updateFocusedTable]);

  const handleFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setError(null);
    setNotice(null);

    const invalid = incoming.filter((f) => !f.name.toLowerCase().endsWith('.xlsx'));
    const valid = incoming.filter((f) => f.name.toLowerCase().endsWith('.xlsx'));
    if (invalid.length > 0) {
      const names = invalid.map((f) => `"${f.name}"`).join(', ');
      setError(`Only .xlsx Source Files are supported. Rejected: ${names}.`);
    }
    if (valid.length === 0) return;

    setUploading(true);
    try {
      const uploaded: UploadedSourceFile[] = [];
      for (const file of valid) {
        uploaded.push(await apiClient.uploadSourceFile(file));
      }
      onUploadedFilesChange([...uploadedFiles, ...uploaded]);

      const firstFile = uploaded[0];
      const firstSheet = firstFile?.sheets[0];
      if (selectedTables.length === 0 && firstFile && firstSheet) {
        const table: SelectedSourceTable = {
          id: makeTableId(firstFile.upload_id, firstSheet.name),
          upload_id: firstFile.upload_id,
          filename: firstFile.filename,
          sheet: firstSheet.name,
          header_row: 1,
          headers: [],
          total_rows: firstSheet.row_count,
          merged_regions: [],
          merge_rules: createDefaultMergeRules(),
          ignore_rules: createDefaultIgnoreRules(),
        };
        selectedTablesRef.current = [table];
        onSelectedTablesChange([table]);
        setFocused({ upload_id: firstFile.upload_id, filename: firstFile.filename, sheet: firstSheet.name });
      } else if (!focused && firstFile && firstSheet) {
        setFocused({ upload_id: firstFile.upload_id, filename: firstFile.filename, sheet: firstSheet.name });
      }
      setNotice(`Uploaded ${uploaded.length} Source File${uploaded.length === 1 ? '' : 's'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload Source File.');
    } finally {
      setUploading(false);
    }
  };

  const handleToggleSheet = (file: UploadedSourceFile, sheetName: string, rowCount: number) => {
    const id = makeTableId(file.upload_id, sheetName);
    if (selectedTables.some((t) => t.id === id)) {
      onSelectedTablesChange(selectedTables.filter((t) => t.id !== id));
      return;
    }
    const isFocused = focused?.upload_id === file.upload_id && focused?.sheet === sheetName;
    const newEntry: SelectedSourceTable = {
      id,
      upload_id: file.upload_id,
      filename: file.filename,
      sheet: sheetName,
      header_row: isFocused && preview ? preview.header_row : 1,
      headers: isFocused && preview ? preview.headers : [],
      total_rows: isFocused && preview ? preview.total_rows : rowCount,
      merged_regions: isFocused && preview ? preview.merged_regions ?? [] : [],
      merge_rules: createDefaultMergeRules(),
      ignore_rules: createDefaultIgnoreRules(),
    };
    const nextSelected = [...selectedTables, newEntry];
    selectedTablesRef.current = nextSelected;
    onSelectedTablesChange(nextSelected);
    setFocused({ upload_id: file.upload_id, filename: file.filename, sheet: sheetName });
  };

  const handleFocusSheet = (file: UploadedSourceFile, sheetName: string) => {
    setFocused({ upload_id: file.upload_id, filename: file.filename, sheet: sheetName });
  };

  const handleRemoveFile = async (file: UploadedSourceFile) => {
    setError(null);
    setNotice(null);
    try {
      await apiClient.deleteSourceFile(file.upload_id);
      const nextFiles = uploadedFiles.filter((f) => f.upload_id !== file.upload_id);
      const nextSelected = selectedTables.filter((t) => t.upload_id !== file.upload_id);
      onUploadedFilesChange(nextFiles);
      onSelectedTablesChange(nextSelected);
      if (focused?.upload_id === file.upload_id) {
        loadedSheetKeyRef.current = null;
        const nextFocus = getInitialFocus(nextSelected, nextFiles);
        setFocused(nextFocus);
        if (!nextFocus) setPreview(null);
      }
      setNotice(`Removed "${file.filename}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove Source File.');
    }
  };

  const handleHeaderRowChange = (nextRow: number) => {
    if (!focused || Number.isNaN(nextRow) || nextRow < 1) return;
    setHeaderRowInput(String(nextRow));
    setPage(1);
    void loadPreview(focused, nextRow, 1);
  };

  const handlePageChange = (nextPage: number) => {
    if (!focused || nextPage < 1) return;
    void loadPreview(focused, preview?.header_row ?? 1, nextPage);
  };

  const handleMergeRulesChange = (nextRules: MergeFillRules) => {
    updateFocusedTable((t) => ({ ...t, merge_rules: nextRules }));
  };

  const handleConfirmSuggestedMerges = () => {
    const suggested = matchedProfile?.profile.merge_rules;
    if (!suggested) return;
    handleMergeRulesChange({
      default_vertical:
        suggested.default_vertical === 'unconfirmed' ? 'fill' : suggested.default_vertical,
      default_horizontal:
        suggested.default_horizontal === 'unconfirmed' ? 'ignore_row' : suggested.default_horizontal,
      column_overrides: { ...(suggested.column_overrides ?? {}) },
      region_overrides: { ...(suggested.region_overrides ?? {}) },
    });
  };

  const handleToggleManualRow = (rowNumber: number) => {
    updateFocusedTable((t) => {
      const rules = t.ignore_rules ?? createDefaultIgnoreRules();
      const exists = rules.manual_rows.includes(rowNumber);
      const nextManual = exists
        ? rules.manual_rows.filter((r) => r !== rowNumber)
        : [...rules.manual_rows, rowNumber].sort((a, b) => a - b);
      return { ...t, ignore_rules: { ...rules, manual_rows: nextManual } };
    });
  };

  const handleManualRangesChange = (value: string) => {
    updateFocusedTable((t) => {
      const rules = t.ignore_rules ?? createDefaultIgnoreRules();
      return { ...t, ignore_rules: { ...rules, manual_ranges: value } };
    });
  };

  const handleToggleColumnRule = (rule: ColumnGarbageRule) => {
    updateFocusedTable((t) => {
      const rules = t.ignore_rules ?? createDefaultIgnoreRules();
      const exists = rules.column_rules.some((r) => ruleEquals(r, rule));
      const nextColumnRules = exists
        ? rules.column_rules.filter((r) => !ruleEquals(r, rule))
        : [...rules.column_rules, rule];
      return { ...t, ignore_rules: { ...rules, column_rules: nextColumnRules } };
    });
  };

  const handleRegionOverrideFromPopover = (
    regionId: string,
    action: 'fill' | 'keep_blank' | 'ignore_row',
  ) => {
    handleMergeRulesChange({
      ...currentMergeRules,
      region_overrides: { ...currentMergeRules.region_overrides, [regionId]: action },
    });
  };

  const handleCellActivate = (
    cellEl: HTMLElement,
    rowNumber: number,
    colIdx: number,
    effectiveValue: unknown,
    region: MergedRegion | null,
  ) => {
    if (!preview) return;
    if (rowNumber <= preview.header_row) {
      handleHeaderRowChange(rowNumber);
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
  };

  const maxColumns = preview
    ? Math.max(preview.headers.length, ...preview.raw_rows.map((r) => r.cells.length), 1)
    : 0;
  const mergedRegions = useMemo(() => preview?.merged_regions ?? [], [preview]);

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

  const totalSheetRows = preview?.total_sheet_rows ?? preview?.raw_rows.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalSheetRows / PREVIEW_PAGE_SIZE));
  const pageStartRow = totalSheetRows === 0 ? 0 : (page - 1) * PREVIEW_PAGE_SIZE + 1;
  const pageEndRow = Math.min(totalSheetRows, page * PREVIEW_PAGE_SIZE);

  return {
    focused,
    focusedTable,
    preview,
    headerRowInput,
    setHeaderRowInput,
    page,
    activeTab,
    setActiveTab,
    showIgnoredInline,
    setShowIgnoredInline,
    cellPopover,
    matchedProfile,
    profileRulesNotice,
    setProfileRulesNotice,
    uploading,
    loadingPreview,
    dragging,
    setDragging,
    error,
    notice,
    currentMergeRules,
    currentIgnoreRules,
    maxColumns,
    mergedRegions,
    ignoredRowsOnPage,
    visibleGridRows,
    popoverRuleInfo,
    totalSheetRows,
    totalPages,
    pageStartRow,
    pageEndRow,
    handleClosePopover,
    handleFiles,
    handleToggleSheet,
    handleFocusSheet,
    handleRemoveFile,
    handleHeaderRowChange,
    handlePageChange,
    handleMergeRulesChange,
    handleConfirmSuggestedMerges,
    handleToggleManualRow,
    handleManualRangesChange,
    handleToggleColumnRule,
    handleRegionOverrideFromPopover,
    handleCellActivate,
  };
}
