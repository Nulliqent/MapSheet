import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Filter,
  RotateCcw,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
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
  countUnconfirmedMerges,
  createDefaultIgnoreRules,
  createDefaultMergeRules,
  evaluatePreviewRows,
  normalizeCellText,
} from '../utils/tableCleanup';
import { MergeConfirmationBanner } from './MergeConfirmationBanner';

interface UploadTablesStepProps {
  selectedSchemaId?: string | null;
  uploadedFiles: UploadedSourceFile[];
  selectedTables: SelectedSourceTable[];
  onUploadedFilesChange: (next: UploadedSourceFile[]) => void;
  onSelectedTablesChange: (next: SelectedSourceTable[]) => void;
}

interface FocusedSheet {
  upload_id: string;
  filename: string;
  sheet: string;
}

interface CellPopoverState {
  rowNumber: number;
  colIdx: number;
  columnHeader: string;
  rawValue: unknown;
  region: MergedRegion | null;
  top: number;
  left: number;
}

const PREVIEW_PAGE_SIZE = 50;

function makeTableId(uploadId: string, sheet: string): string {
  return `${uploadId}::${sheet}`;
}

function columnLetter(index: number): string {
  let n = index;
  let label = '';
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

function ruleEquals(a: ColumnGarbageRule, b: ColumnGarbageRule): boolean {
  return (
    a.column === b.column &&
    Boolean(a.match_empty) === Boolean(b.match_empty) &&
    a.value.trim().toLowerCase() === b.value.trim().toLowerCase()
  );
}

export function UploadTablesStep({
  selectedSchemaId,
  uploadedFiles,
  selectedTables,
  onUploadedFilesChange,
  onSelectedTablesChange,
}: UploadTablesStepProps) {
  const initialFocus: FocusedSheet | null = (() => {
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
  })();

  const [focused, setFocused] = useState<FocusedSheet | null>(initialFocus);
  const [preview, setPreview] = useState<SheetPreview | null>(null);
  const [headerRowInput, setHeaderRowInput] = useState<string>('1');
  const [page, setPage] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<'grid' | 'ignored'>('grid');
  const [showIgnoredInline, setShowIgnoredInline] = useState<boolean>(true);
  const [cellPopover, setCellPopover] = useState<CellPopoverState | null>(null);
  const [matchedProfile, setMatchedProfile] = useState<ProfileMatchResult | null>(null);
  const [profileRulesNotice, setProfileRulesNotice] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const selectedTablesRef = useRef(selectedTables);
  selectedTablesRef.current = selectedTables;
  const appliedProfileTablesRef = useRef<Set<string>>(new Set());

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

  const updateFocusedTable = (updater: (table: SelectedSourceTable) => SelectedSourceTable) => {
    if (!focusedTableId) return;
    const current = selectedTablesRef.current;
    if (!current.some((t) => t.id === focusedTableId)) return;
    const next = current.map((t) => (t.id === focusedTableId ? updater(t) : t));
    selectedTablesRef.current = next;
    onSelectedTablesChange(next);
  };

  // Dismiss cell popover on Escape or outside click
  useEffect(() => {
    if (!cellPopover) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCellPopover(null);
    };
    const handlePointer = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setCellPopover(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handlePointer);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handlePointer);
    };
  }, [cellPopover]);

  const loadPreview = async (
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
  };

  useEffect(() => {
    if (!focused) {
      setPreview(null);
      return;
    }
    if (preview && preview.upload_id === focused.upload_id && preview.sheet === focused.sheet) {
      return;
    }
    const existing = selectedTablesRef.current.find(
      (t) => t.id === makeTableId(focused.upload_id, focused.sheet),
    );
    const row = existing?.header_row ?? 1;
    setHeaderRowInput(String(row));
    setPage(1);
    setActiveTab('grid');
    setMatchedProfile(null);
    setProfileRulesNotice(null);
    void loadPreview(focused, row, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused?.upload_id, focused?.sheet]);

  // Auto-match saved Mapping Profile when headers load to auto-apply column ignore rules & suggest merge rules
  useEffect(() => {
    if (
      !selectedSchemaId ||
      !focusedTableId ||
      !preview ||
      preview.headers.length === 0 ||
      typeof apiClient.matchProfiles !== 'function'
    ) {
      setMatchedProfile(null);
      return;
    }
    let active = true;
    apiClient
      .matchProfiles(selectedSchemaId, preview.headers)
      .then((matches) => {
        if (!active) return;
        const best = matches[0] ?? null;
        setMatchedProfile(best);
        if (!best) return;

        const key = `${focusedTableId}::${best.profile.id}`;
        if (appliedProfileTablesRef.current.has(key)) return;

        const savedIgnoreRules = best.profile.column_ignore_rules ?? [];
        if (savedIgnoreRules.length > 0) {
          appliedProfileTablesRef.current.add(key);
          updateFocusedTable((t) => {
            const existing = t.ignore_rules ?? createDefaultIgnoreRules();
            const mergedColumnRules = [...existing.column_rules];
            for (const rule of savedIgnoreRules) {
              if (!mergedColumnRules.some((r) => ruleEquals(r, rule))) {
                mergedColumnRules.push(rule);
              }
            }
            return {
              ...t,
              ignore_rules: {
                ...existing,
                column_rules: mergedColumnRules,
              },
            };
          });
          setProfileRulesNotice(
            `Auto-applied ${savedIgnoreRules.length} saved column ignore rule${savedIgnoreRules.length === 1 ? '' : 's'} from Mapping Profile "${best.profile.name}".`,
          );
        }
      })
      .catch(() => {
        // Non-blocking: profile auto-match is optional in Step 2
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSchemaId, focusedTableId, preview?.headers.join('|')]);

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
        const res = await apiClient.uploadSourceFile(file);
        uploaded.push(res);
      }

      const nextFiles = [...uploadedFiles, ...uploaded];
      onUploadedFilesChange(nextFiles);

      let nextSelected = [...selectedTables];
      let nextFocus = focused;

      if (nextSelected.length === 0 && uploaded[0]?.sheets.length > 0) {
        const firstFile = uploaded[0];
        const firstSheet = firstFile.sheets[0];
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
        nextSelected = [table];
        selectedTablesRef.current = nextSelected;
        onSelectedTablesChange(nextSelected);
        nextFocus = {
          upload_id: firstFile.upload_id,
          filename: firstFile.filename,
          sheet: firstSheet.name,
        };
        setFocused(nextFocus);
      } else if (!nextFocus && uploaded[0]?.sheets.length > 0) {
        nextFocus = {
          upload_id: uploaded[0].upload_id,
          filename: uploaded[0].filename,
          sheet: uploaded[0].sheets[0].name,
        };
        setFocused(nextFocus);
      }

      setNotice(
        `Uploaded ${uploaded.length} Source File${uploaded.length === 1 ? '' : 's'}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload Source File.');
    } finally {
      setUploading(false);
    }
  };

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      void handleFiles(event.target.files);
    }
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files) {
      void handleFiles(event.dataTransfer.files);
    }
  };

  const handleToggleSheet = async (file: UploadedSourceFile, sheetName: string, rowCount: number) => {
    const id = makeTableId(file.upload_id, sheetName);
    const exists = selectedTables.some((t) => t.id === id);

    if (exists) {
      const next = selectedTables.filter((t) => t.id !== id);
      onSelectedTablesChange(next);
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

    const target: FocusedSheet = {
      upload_id: file.upload_id,
      filename: file.filename,
      sheet: sheetName,
    };
    setFocused(target);
  };

  const handleFocusSheet = (file: UploadedSourceFile, sheetName: string) => {
    setFocused({
      upload_id: file.upload_id,
      filename: file.filename,
      sheet: sheetName,
    });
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
        if (nextSelected.length > 0) {
          setFocused({
            upload_id: nextSelected[0].upload_id,
            filename: nextSelected[0].filename,
            sheet: nextSelected[0].sheet,
          });
        } else if (nextFiles.length > 0 && nextFiles[0].sheets.length > 0) {
          setFocused({
            upload_id: nextFiles[0].upload_id,
            filename: nextFiles[0].filename,
            sheet: nextFiles[0].sheets[0].name,
          });
        } else {
          setFocused(null);
          setPreview(null);
        }
      }

      setNotice(`Removed "${file.filename}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove Source File.');
    }
  };

  const handleHeaderRowChange = (nextRow: number) => {
    if (!focused || Number.isNaN(nextRow) || nextRow < 1) return;
    setHeaderRowInput(String(nextRow));
    void loadPreview(focused, nextRow, page);
  };

  const handlePageChange = (nextPage: number) => {
    if (!focused || nextPage < 1) return;
    const headerRow = preview?.header_row ?? 1;
    void loadPreview(focused, headerRow, nextPage);
  };

  const handleMergeRulesChange = (nextRules: MergeFillRules) => {
    updateFocusedTable((t) => ({
      ...t,
      merge_rules: nextRules,
    }));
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
      return {
        ...t,
        ignore_rules: {
          ...rules,
          manual_rows: nextManual,
        },
      };
    });
  };

  const handleManualRangesChange = (value: string) => {
    updateFocusedTable((t) => {
      const rules = t.ignore_rules ?? createDefaultIgnoreRules();
      return {
        ...t,
        ignore_rules: {
          ...rules,
          manual_ranges: value,
        },
      };
    });
  };

  const handleToggleColumnRule = (rule: ColumnGarbageRule) => {
    updateFocusedTable((t) => {
      const rules = t.ignore_rules ?? createDefaultIgnoreRules();
      const exists = rules.column_rules.some((r) => ruleEquals(r, rule));
      const nextColumnRules = exists
        ? rules.column_rules.filter((r) => !ruleEquals(r, rule))
        : [...rules.column_rules, rule];
      return {
        ...t,
        ignore_rules: {
          ...rules,
          column_rules: nextColumnRules,
        },
      };
    });
  };

  const handleRegionOverrideFromPopover = (
    regionId: string,
    action: 'fill' | 'keep_blank' | 'ignore_row',
  ) => {
    handleMergeRulesChange({
      ...currentMergeRules,
      region_overrides: {
        ...currentMergeRules.region_overrides,
        [regionId]: action,
      },
    });
  };

  const maxColumns = preview
    ? Math.max(
        preview.headers.length,
        ...preview.raw_rows.map((r) => r.cells.length),
        1,
      )
    : 0;

  const mergedRegions = preview?.merged_regions ?? [];

  const evaluatedRows = useMemo(() => {
    if (!preview) return [];
    return evaluatePreviewRows(
      preview.raw_rows,
      preview.header_row,
      preview.headers,
      mergedRegions,
      currentMergeRules,
      currentIgnoreRules,
      maxColumns,
    );
  }, [preview, mergedRegions, currentMergeRules, currentIgnoreRules, maxColumns]);

  const ignoredRowsOnPage = useMemo(
    () => evaluatedRows.filter((r) => r.ignored),
    [evaluatedRows],
  );

  const visibleGridRows = useMemo(
    () => (showIgnoredInline ? evaluatedRows : evaluatedRows.filter((r) => !r.ignored)),
    [evaluatedRows, showIgnoredInline],
  );

  const totalSheetRows = preview?.total_sheet_rows ?? preview?.raw_rows.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalSheetRows / PREVIEW_PAGE_SIZE));
  const pageStartRow = totalSheetRows === 0 ? 0 : (page - 1) * PREVIEW_PAGE_SIZE + 1;
  const pageEndRow = Math.min(totalSheetRows, page * PREVIEW_PAGE_SIZE);

  // Compute match count for the currently open cell popover
  const popoverRuleInfo = useMemo(() => {
    if (!cellPopover || !preview) return null;
    const cellInfo = normalizeCellText(cellPopover.rawValue);
    const candidateRule: ColumnGarbageRule = {
      column: cellPopover.columnHeader,
      value: cellInfo.isEmpty ? '' : cellInfo.display,
      match_empty: cellInfo.isEmpty,
    };
    const isActive = currentIgnoreRules.column_rules.some((r) => ruleEquals(r, candidateRule));
    let matchingCount = 0;
    for (const row of evaluatedRows) {
      if (row.row_number <= preview.header_row) continue;
      const cell = row.cells[cellPopover.colIdx];
      if (!cell) continue;
      const info = normalizeCellText(cell.value);
      if (candidateRule.match_empty) {
        if (info.isEmpty) matchingCount += 1;
      } else if (!info.isEmpty && info.normalized === cellInfo.normalized) {
        matchingCount += 1;
      }
    }
    return { candidateRule, isActive, matchingCount, displayValue: cellInfo.isEmpty ? '(empty)' : `"${cellInfo.display}"` };
  }, [cellPopover, preview, currentIgnoreRules.column_rules, evaluatedRows]);

  const handleDataCellClick = (
    event: React.MouseEvent<HTMLTableCellElement>,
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
    const rect = event.currentTarget.getBoundingClientRect();
    const popoverWidth = 280;
    const clampedLeft = Math.min(
      Math.max(12, rect.left),
      Math.max(12, window.innerWidth - popoverWidth - 16),
    );
    const clampedTop = Math.min(rect.bottom + 6, Math.max(12, window.innerHeight - 230));
    const colHeader = preview.headers[colIdx] ?? `Column ${colIdx + 1}`;
    setCellPopover({
      rowNumber,
      colIdx,
      columnHeader: colHeader,
      rawValue: effectiveValue,
      region,
      top: clampedTop,
      left: clampedLeft,
    });
  };

  return (
    <div className="flex flex-1 min-h-0">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={handleFileInputChange}
        className="hidden"
        aria-label="Upload .xlsx Source Files"
      />

      {/* Left rail: Source Files & Source Tables */}
      <aside
        className="flex w-72 shrink-0 flex-col border-r p-3"
        style={{
          backgroundColor: 'var(--ms-surface)',
          borderColor: 'var(--ms-border)',
        }}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ms-fg-muted)' }}
          >
            Source Files ({uploadedFiles.length})
          </h2>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors duration-150 disabled:opacity-50 cursor-pointer"
            style={{
              backgroundColor: 'var(--ms-primary-soft)',
              color: 'var(--ms-primary)',
            }}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{uploading ? 'Uploading…' : 'Add .xlsx'}</span>
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
          {uploadedFiles.length === 0 ? (
            <p
              className="rounded border border-dashed p-3 text-xs leading-relaxed"
              style={{
                borderColor: 'var(--ms-border-strong)',
                color: 'var(--ms-fg-muted)',
              }}
            >
              No Source Files uploaded yet. Drop one or more <span className="ms-mono">.xlsx</span> workbooks to inspect their worksheets.
            </p>
          ) : (
            uploadedFiles.map((file) => (
              <div
                key={file.upload_id}
                className="rounded border overflow-hidden"
                style={{
                  backgroundColor: 'var(--ms-ground)',
                  borderColor: 'var(--ms-border)',
                }}
              >
                <div
                  className="flex items-center justify-between gap-2 border-b px-2.5 py-2"
                  style={{
                    backgroundColor: 'var(--ms-surface-subtle)',
                    borderColor: 'var(--ms-border)',
                  }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileSpreadsheet
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--ms-primary)' }}
                      aria-hidden="true"
                    />
                    <span
                      className="truncate text-xs font-semibold"
                      title={file.filename}
                      style={{ color: 'var(--ms-fg)' }}
                    >
                      {file.filename}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFile(file)}
                    aria-label={`Remove ${file.filename}`}
                    className="rounded p-1 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
                    style={{ color: 'var(--ms-danger)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <ul className="divide-y" style={{ borderColor: 'var(--ms-border)' }}>
                  {file.sheets.map((sheet) => {
                    const id = makeTableId(file.upload_id, sheet.name);
                    const selectedEntry = selectedTables.find((t) => t.id === id);
                    const isChecked = Boolean(selectedEntry);
                    const isFocused =
                      focused?.upload_id === file.upload_id && focused?.sheet === sheet.name;
                    const unconfirmed = selectedEntry
                      ? countUnconfirmedMerges(selectedEntry.merged_regions, selectedEntry.merge_rules)
                      : { total: 0, vertical: 0, horizontal: 0 };

                    return (
                      <li
                        key={id}
                        className="flex items-center gap-2 px-2.5 py-1.5 transition-colors duration-150"
                        style={{
                          backgroundColor: isFocused
                            ? 'var(--ms-primary-soft)'
                            : 'transparent',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSheet(file, sheet.name, sheet.row_count)}
                          aria-label={`Include ${sheet.name} from ${file.filename}`}
                          className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[var(--ms-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleFocusSheet(file, sheet.name)}
                          className="flex flex-1 items-center justify-between gap-2 min-w-0 text-left cursor-pointer"
                        >
                          <span
                            className="truncate text-xs font-medium"
                            style={{
                              color: isFocused ? 'var(--ms-primary)' : 'var(--ms-fg)',
                            }}
                          >
                            {sheet.name}
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            {unconfirmed.total > 0 && (
                              <span
                                title={`${unconfirmed.total} unconfirmed merged region(s)`}
                                className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--ms-warning-soft)',
                                  color: 'var(--ms-warning)',
                                }}
                              >
                                <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                                {unconfirmed.total}
                              </span>
                            )}
                            <span
                              className="ms-mono text-[11px]"
                              style={{ color: 'var(--ms-fg-muted)' }}
                            >
                              {selectedEntry ? `R${selectedEntry.header_row} · ` : ''}
                              {sheet.row_count}r
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>

        <div
          className="mt-3 pt-2.5 border-t flex items-center justify-between text-xs"
          style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
        >
          <span>Selected Source Tables</span>
          <span className="ms-mono font-semibold" style={{ color: 'var(--ms-fg)' }}>
            {selectedTables.length}
          </span>
        </div>
      </aside>

      {/* Main workspace: Dropzone + Raw-Row Header Preview & Cleanup */}
      <main className="flex flex-1 flex-col overflow-y-auto p-6">
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--ms-danger-soft)',
                borderColor: 'var(--ms-danger)',
                color: 'var(--ms-danger)',
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--ms-success-soft)',
                borderColor: 'var(--ms-success)',
                color: 'var(--ms-success)',
              }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {profileRulesNotice && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--ms-primary-soft)',
                borderColor: 'var(--ms-primary)',
                color: 'var(--ms-primary)',
              }}
            >
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{profileRulesNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setProfileRulesNotice(null)}
                aria-label="Dismiss profile notice"
                className="rounded p-0.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {uploadedFiles.length === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className="mx-auto my-auto flex w-full max-w-xl flex-col items-center justify-center rounded-md border-2 border-dashed p-10 text-center transition-colors duration-150"
              style={{
                backgroundColor: dragging ? 'var(--ms-primary-soft)' : 'var(--ms-surface)',
                borderColor: dragging ? 'var(--ms-primary)' : 'var(--ms-border-strong)',
              }}
            >
              <div
                className="mb-4 flex h-12 w-12 items-center justify-center rounded-md border"
                style={{
                  backgroundColor: 'var(--ms-primary-soft)',
                  borderColor: 'var(--ms-border)',
                  color: 'var(--ms-primary)',
                }}
              >
                <FileSpreadsheet className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="text-lg font-semibold" style={{ color: 'var(--ms-fg)' }}>
                Drop .xlsx Source Files here
              </h1>
              <p
                className="mt-2 max-w-md text-xs leading-relaxed"
                style={{ color: 'var(--ms-fg-muted)' }}
              >
                Upload one or more <span className="ms-mono">.xlsx</span> workbooks. Select worksheets to include as Source Tables, lock header rows, confirm merged cells, and set Row Ignore Rules. Files are ephemeral and auto-purged after 24 hours.
              </p>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 flex items-center gap-1.5 rounded px-4 py-2 text-xs font-semibold transition-colors duration-150 disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: 'var(--ms-primary)',
                  color: 'var(--ms-primary-fg)',
                }}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{uploading ? 'Uploading…' : 'Browse .xlsx Files'}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Compact drop strip for adding more Source Files */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed px-4 py-2.5 transition-colors duration-150"
                style={{
                  backgroundColor: dragging ? 'var(--ms-primary-soft)' : 'var(--ms-surface)',
                  borderColor: dragging ? 'var(--ms-primary)' : 'var(--ms-border-strong)',
                }}
              >
                <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                  <Upload className="h-4 w-4 shrink-0" style={{ color: 'var(--ms-primary)' }} aria-hidden="true" />
                  <span>
                    Drag and drop additional <span className="ms-mono">.xlsx</span> Source Files here to union multiple workbooks in this session.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded border px-2.5 py-1 text-xs font-medium cursor-pointer"
                  style={{
                    borderColor: 'var(--ms-border-strong)',
                    backgroundColor: 'var(--ms-surface-subtle)',
                    color: 'var(--ms-fg)',
                  }}
                >
                  {uploading ? 'Uploading…' : 'Add More Files'}
                </button>
              </div>

              {/* Raw-Row Preview, Merge Fill Rules & Row Ignore Rules */}
              {focused && (
                <section
                  className="flex flex-col rounded-md border overflow-hidden"
                  style={{
                    backgroundColor: 'var(--ms-surface)',
                    borderColor: 'var(--ms-border)',
                  }}
                >
                  {/* Panel Header */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
                    style={{
                      backgroundColor: 'var(--ms-surface-subtle)',
                      borderColor: 'var(--ms-border)',
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Table2 className="h-4 w-4 shrink-0" style={{ color: 'var(--ms-primary)' }} aria-hidden="true" />
                      <div className="min-w-0">
                        <h1 className="truncate text-sm font-semibold" style={{ color: 'var(--ms-fg)' }}>
                          {focused.sheet}
                          <span className="ml-2 text-xs font-normal" style={{ color: 'var(--ms-fg-muted)' }}>
                            ({focused.filename})
                          </span>
                        </h1>
                        <p className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                          Click a row number to set header row, or click any data cell to ignore rows matching its value.
                          {preview && (
                            <span className="ms-mono ml-2">
                              {preview.total_rows} data row{preview.total_rows === 1 ? '' : 's'}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {/* Raw Grid / Ignored Rows segmented tab toggle */}
                      <div
                        className="inline-flex rounded border p-0.5 text-xs"
                        style={{
                          backgroundColor: 'var(--ms-ground)',
                          borderColor: 'var(--ms-border-strong)',
                        }}
                        role="tablist"
                        aria-label="Source Table view"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activeTab === 'grid'}
                          onClick={() => setActiveTab('grid')}
                          className="rounded px-2.5 py-1 font-medium transition-colors duration-150 cursor-pointer"
                          style={{
                            backgroundColor: activeTab === 'grid' ? 'var(--ms-primary)' : 'transparent',
                            color: activeTab === 'grid' ? 'var(--ms-primary-fg)' : 'var(--ms-fg-muted)',
                          }}
                        >
                          Raw Grid
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activeTab === 'ignored'}
                          onClick={() => setActiveTab('ignored')}
                          className="flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors duration-150 cursor-pointer"
                          style={{
                            backgroundColor: activeTab === 'ignored' ? 'var(--ms-primary)' : 'transparent',
                            color: activeTab === 'ignored' ? 'var(--ms-primary-fg)' : 'var(--ms-fg-muted)',
                          }}
                        >
                          <span>Ignored Rows</span>
                          <span
                            className="ms-mono rounded px-1 py-0.2 text-[10px] font-semibold"
                            style={{
                              backgroundColor:
                                activeTab === 'ignored'
                                  ? 'rgba(255,255,255,0.2)'
                                  : ignoredRowsOnPage.length > 0
                                    ? 'var(--ms-warning-soft)'
                                    : 'var(--ms-surface-subtle)',
                              color:
                                activeTab === 'ignored'
                                  ? 'var(--ms-primary-fg)'
                                  : ignoredRowsOnPage.length > 0
                                    ? 'var(--ms-warning)'
                                    : 'var(--ms-fg-muted)',
                            }}
                          >
                            {ignoredRowsOnPage.length}
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="header-row-input"
                          className="text-xs font-medium"
                          style={{ color: 'var(--ms-fg-muted)' }}
                        >
                          Header Row
                        </label>
                        <input
                          id="header-row-input"
                          type="number"
                          min={1}
                          value={headerRowInput}
                          onChange={(e) => {
                            setHeaderRowInput(e.target.value);
                            const parsed = Number.parseInt(e.target.value, 10);
                            if (!Number.isNaN(parsed) && parsed >= 1) {
                              void loadPreview(focused, parsed, page);
                            }
                          }}
                          className="ms-mono w-20 rounded border px-2 py-1 text-xs font-semibold"
                          style={{
                            backgroundColor: 'var(--ms-ground)',
                            borderColor: 'var(--ms-border-strong)',
                            color: 'var(--ms-fg)',
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Merge Fill Rules Confirmation Banner */}
                  {focusedTable && (
                    <MergeConfirmationBanner
                      mergedRegions={mergedRegions}
                      mergeRules={currentMergeRules}
                      onChange={handleMergeRulesChange}
                      suggestedProfileName={matchedProfile?.profile.name ?? null}
                      suggestedMergeRules={matchedProfile?.profile.merge_rules ?? null}
                      onConfirmSuggested={handleConfirmSuggestedMerges}
                    />
                  )}

                  {/* Row Ignore Rules Toolbar */}
                  {focusedTable && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2"
                      style={{
                        backgroundColor: 'var(--ms-surface)',
                        borderColor: 'var(--ms-border)',
                      }}
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Filter className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ms-fg-muted)' }} aria-hidden="true" />
                          <label
                            htmlFor="ignore-ranges-input"
                            className="text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: 'var(--ms-fg-muted)' }}
                          >
                            Ignore Rows
                          </label>
                          <input
                            id="ignore-ranges-input"
                            type="text"
                            placeholder="e.g. 2, 5-8"
                            value={currentIgnoreRules.manual_ranges}
                            onChange={(e) => handleManualRangesChange(e.target.value)}
                            className="ms-mono w-32 rounded border px-2 py-1 text-xs"
                            style={{
                              backgroundColor: 'var(--ms-ground)',
                              borderColor: 'var(--ms-border-strong)',
                              color: 'var(--ms-fg)',
                            }}
                          />
                        </div>

                        {currentIgnoreRules.column_rules.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {currentIgnoreRules.column_rules.map((rule) => {
                              const key = `${rule.column}::${rule.match_empty ? '__EMPTY__' : rule.value}`;
                              const valLabel =
                                rule.match_empty || rule.value.trim() === ''
                                  ? '(empty)'
                                  : `"${rule.value.trim()}"`;
                              return (
                                <span
                                  key={key}
                                  className="ms-mono inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium"
                                  style={{
                                    backgroundColor: 'var(--ms-warning-soft)',
                                    borderColor: 'var(--ms-warning)',
                                    color: 'var(--ms-warning)',
                                  }}
                                >
                                  <span>
                                    {rule.column} = {valLabel}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleColumnRule(rule)}
                                    aria-label={`Remove ignore rule ${rule.column} = ${valLabel}`}
                                    className="rounded p-0.5 hover:opacity-75 cursor-pointer"
                                  >
                                    <X className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                            Click any data cell below to add a column garbage-value rule.
                          </span>
                        )}
                      </div>

                      {activeTab === 'grid' && (
                        <button
                          type="button"
                          onClick={() => setShowIgnoredInline((prev) => !prev)}
                          aria-pressed={showIgnoredInline}
                          className="flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 cursor-pointer"
                          style={{
                            borderColor: 'var(--ms-border-strong)',
                            backgroundColor: showIgnoredInline ? 'var(--ms-surface-subtle)' : 'var(--ms-ground)',
                            color: 'var(--ms-fg)',
                          }}
                        >
                          {showIgnoredInline ? (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{showIgnoredInline ? 'Showing ignored inline' : 'Hiding ignored rows'}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Extracted Column Headers Strip */}
                  <div
                    className="border-b px-4 py-2"
                    style={{
                      backgroundColor: 'var(--ms-ground)',
                      borderColor: 'var(--ms-border)',
                    }}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--ms-fg-muted)' }}
                      >
                        Extracted Column Headers ({preview?.headers.length ?? 0})
                      </span>
                    </div>
                    <div
                      data-testid="extracted-headers"
                      className="flex flex-wrap gap-1.5"
                    >
                      {loadingPreview && !preview ? (
                        <span className="text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                          Loading preview…
                        </span>
                      ) : preview && preview.headers.length > 0 ? (
                        preview.headers.map((header, i) => (
                          <span
                            key={`${header}-${i}`}
                            className="ms-mono rounded border px-2 py-0.5 text-xs font-medium"
                            style={{
                              backgroundColor: 'var(--ms-primary-soft)',
                              borderColor: 'var(--ms-primary)',
                              color: 'var(--ms-primary)',
                            }}
                          >
                            {header}
                          </span>
                        ))
                      ) : (
                        <span
                          className="rounded px-2 py-0.5 text-xs font-medium"
                          style={{
                            backgroundColor: 'var(--ms-warning-soft)',
                            color: 'var(--ms-warning)',
                          }}
                        >
                          Selected header row has no column names. Pick a non-empty row below.
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Tab 1: Raw Spreadsheet Preview Grid */}
                  {activeTab === 'grid' ? (
                    <div className="overflow-x-auto">
                      {preview && visibleGridRows.length > 0 ? (
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr
                              className="border-b text-[11px] font-semibold uppercase tracking-wider"
                              style={{
                                backgroundColor: 'var(--ms-surface-subtle)',
                                borderColor: 'var(--ms-border)',
                                color: 'var(--ms-fg-muted)',
                              }}
                            >
                              <th className="w-28 border-r px-2.5 py-1.5" style={{ borderColor: 'var(--ms-border)' }}>
                                Row
                              </th>
                              {Array.from({ length: maxColumns }).map((_, colIdx) => (
                                <th
                                  key={colIdx}
                                  className="ms-mono min-w-28 border-r last:border-r-0 px-2.5 py-1.5"
                                  style={{ borderColor: 'var(--ms-border)' }}
                                >
                                  <span>{columnLetter(colIdx)}</span>
                                  {preview.headers[colIdx] && (
                                    <span className="ml-1.5 font-sans normal-case font-normal opacity-75">
                                      {preview.headers[colIdx]}
                                    </span>
                                  )}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {visibleGridRows.map((row) => {
                              const isHeader = row.row_number === preview.header_row;
                              const isAboveHeader = row.row_number < preview.header_row;
                              const isDataRow = row.row_number > preview.header_row;

                              return (
                                <tr
                                  key={row.row_number}
                                  data-header-row={isHeader ? 'true' : undefined}
                                  data-ignored-row={row.ignored ? 'true' : undefined}
                                  className="border-b last:border-b-0 transition-colors duration-150"
                                  style={{
                                    borderColor: 'var(--ms-border)',
                                    backgroundColor: isHeader
                                      ? 'var(--ms-primary-soft)'
                                      : row.ignored
                                        ? 'var(--ms-ground)'
                                        : 'transparent',
                                    opacity: isAboveHeader ? 0.5 : row.ignored ? 0.62 : 1,
                                  }}
                                >
                                  <td
                                    className="border-r px-2 py-1"
                                    style={{ borderColor: 'var(--ms-border)' }}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleHeaderRowChange(row.row_number)}
                                        aria-label={`Select row ${row.row_number} as header`}
                                        aria-pressed={isHeader}
                                        className="ms-mono flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium cursor-pointer"
                                        style={{
                                          color: isHeader ? 'var(--ms-primary)' : 'var(--ms-fg-muted)',
                                        }}
                                      >
                                        <span>{row.row_number}</span>
                                        {isHeader && (
                                          <span
                                            className="rounded px-1 text-[10px] font-bold uppercase"
                                            style={{
                                              backgroundColor: 'var(--ms-primary)',
                                              color: 'var(--ms-primary-fg)',
                                            }}
                                          >
                                            HDR
                                          </span>
                                        )}
                                      </button>

                                      {isDataRow && focusedTable && (
                                        <div className="flex items-center gap-1">
                                          {row.ignored && row.reason_type && (
                                            <span
                                              title={row.reason_label ?? 'Ignored'}
                                              className="rounded px-1 py-0.5 text-[9px] font-semibold uppercase"
                                              style={{
                                                backgroundColor:
                                                  row.reason_type === 'column_rule'
                                                    ? 'var(--ms-warning-soft)'
                                                    : 'var(--ms-surface-subtle)',
                                                color:
                                                  row.reason_type === 'column_rule'
                                                    ? 'var(--ms-warning)'
                                                    : 'var(--ms-fg-muted)',
                                              }}
                                            >
                                              {row.reason_type === 'column_rule'
                                                ? 'Rule'
                                                : row.reason_type === 'horizontal_merge'
                                                  ? 'Banner'
                                                  : row.reason_type === 'blank'
                                                    ? 'Blank'
                                                    : 'Skip'}
                                            </span>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => handleToggleManualRow(row.row_number)}
                                            aria-label={
                                              row.is_manual_explicit
                                                ? `Restore row ${row.row_number}`
                                                : `Ignore row ${row.row_number}`
                                            }
                                            title={
                                              row.is_manual_explicit
                                                ? 'Restore manually ignored row'
                                                : 'Ignore this row'
                                            }
                                            className="rounded p-1 transition-colors duration-150 cursor-pointer"
                                            style={{
                                              color: row.is_manual_explicit
                                                ? 'var(--ms-primary)'
                                                : 'var(--ms-fg-muted)',
                                            }}
                                          >
                                            {row.is_manual_explicit ? (
                                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                            ) : (
                                              <EyeOff className="h-3 w-3 opacity-60 hover:opacity-100" aria-hidden="true" />
                                            )}
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </td>

                                  {row.cells.map((cellMeta, colIdx) => {
                                    const cellText = formatCellValue(cellMeta.value);
                                    const isUnconfirmedMerge = cellMeta.mergeAction === 'unconfirmed';
                                    const isFilledMerge = cellMeta.filledByMerge;
                                    const isPopoverTarget =
                                      cellPopover?.rowNumber === row.row_number &&
                                      cellPopover?.colIdx === colIdx;

                                    return (
                                      <td
                                        key={colIdx}
                                        onClick={(e) =>
                                          handleDataCellClick(
                                            e,
                                            row.row_number,
                                            colIdx,
                                            cellMeta.value,
                                            cellMeta.mergeRegion,
                                          )
                                        }
                                        className={`ms-mono max-w-xs truncate border-r last:border-r-0 px-2.5 py-1.5 text-xs cursor-pointer transition-colors duration-150 ${
                                          row.ignored ? 'line-through' : ''
                                        }`}
                                        style={{
                                          borderColor: isUnconfirmedMerge
                                            ? 'var(--ms-warning)'
                                            : 'var(--ms-border)',
                                          backgroundColor: isPopoverTarget
                                            ? 'var(--ms-primary-soft)'
                                            : isUnconfirmedMerge
                                              ? 'var(--ms-warning-soft)'
                                              : isFilledMerge
                                                ? 'var(--ms-primary-soft)'
                                                : undefined,
                                          color: cellText
                                            ? isHeader
                                              ? 'var(--ms-primary)'
                                              : isFilledMerge
                                                ? 'var(--ms-primary)'
                                                : 'var(--ms-fg)'
                                            : 'var(--ms-fg-muted)',
                                          fontWeight: isHeader ? 600 : 400,
                                          fontStyle: isFilledMerge ? 'italic' : 'normal',
                                          outline: isPopoverTarget ? '1px solid var(--ms-primary)' : undefined,
                                        }}
                                        title={
                                          cellMeta.mergeRegion
                                            ? `${cellText || '(empty)'} · Merged ${cellMeta.mergeRegion.id} (${cellMeta.mergeAction})`
                                            : cellText
                                        }
                                      >
                                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                                          <span className="truncate">{cellText || '—'}</span>
                                          {cellMeta.mergeRegion && cellMeta.isMergeAnchor && (
                                            <span
                                              className="shrink-0 rounded px-1 text-[9px] font-semibold uppercase"
                                              style={{
                                                backgroundColor: isUnconfirmedMerge
                                                  ? 'var(--ms-warning)'
                                                  : 'var(--ms-primary)',
                                                color: 'var(--ms-on-status)',
                                              }}
                                            >
                                              {cellMeta.mergeRegion.direction === 'horizontal' ? 'H' : 'V'}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      ) : (
                        <div className="p-6 text-center text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                          {loadingPreview
                            ? 'Loading raw rows…'
                            : preview && preview.raw_rows.length > 0
                              ? 'All rows on this page are currently ignored.'
                              : 'This worksheet has no rows.'}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Tab 2: Dedicated Ignored Rows Preview in Step 2 */
                    <div className="overflow-x-auto">
                      {ignoredRowsOnPage.length === 0 ? (
                        <div className="p-8 text-center text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                          No rows are ignored on this page. Toggle a row number, enter a row range, or click a cell in Raw Grid to ignore garbage values.
                        </div>
                      ) : (
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr
                              className="border-b text-[11px] font-semibold uppercase tracking-wider"
                              style={{
                                backgroundColor: 'var(--ms-surface-subtle)',
                                borderColor: 'var(--ms-border)',
                                color: 'var(--ms-fg-muted)',
                              }}
                            >
                              <th className="w-20 border-r px-3 py-1.5" style={{ borderColor: 'var(--ms-border)' }}>
                                Row
                              </th>
                              <th className="w-56 border-r px-3 py-1.5" style={{ borderColor: 'var(--ms-border)' }}>
                                Reason
                              </th>
                              <th className="border-r px-3 py-1.5" style={{ borderColor: 'var(--ms-border)' }}>
                                Raw Row Values
                              </th>
                              <th className="w-32 px-3 py-1.5 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {ignoredRowsOnPage.map((row) => (
                              <tr
                                key={row.row_number}
                                className="border-b last:border-b-0"
                                style={{ borderColor: 'var(--ms-border)' }}
                              >
                                <td
                                  className="ms-mono border-r px-3 py-2 text-xs font-medium"
                                  style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg)' }}
                                >
                                  #{row.row_number}
                                </td>
                                <td
                                  className="border-r px-3 py-2 text-xs"
                                  style={{ borderColor: 'var(--ms-border)' }}
                                >
                                  <span
                                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium"
                                    style={{
                                      backgroundColor:
                                        row.reason_type === 'column_rule'
                                          ? 'var(--ms-warning-soft)'
                                          : row.reason_type === 'horizontal_merge'
                                            ? 'var(--ms-danger-soft)'
                                            : 'var(--ms-surface-subtle)',
                                      color:
                                        row.reason_type === 'column_rule'
                                          ? 'var(--ms-warning)'
                                          : row.reason_type === 'horizontal_merge'
                                            ? 'var(--ms-danger)'
                                            : 'var(--ms-fg-muted)',
                                    }}
                                  >
                                    {row.reason_label}
                                  </span>
                                </td>
                                <td
                                  className="ms-mono max-w-xl truncate border-r px-3 py-2 text-xs"
                                  style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
                                >
                                  {row.cells
                                    .map((c, idx) => {
                                      const val = formatCellValue(c.value);
                                      if (!val) return null;
                                      const col = preview?.headers[idx] ?? columnLetter(idx);
                                      return `${col}: ${val}`;
                                    })
                                    .filter(Boolean)
                                    .join(' · ') || '(blank row)'}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {row.reason_type === 'manual' && row.is_manual_explicit && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleManualRow(row.row_number)}
                                      className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer"
                                      style={{
                                        borderColor: 'var(--ms-border-strong)',
                                        backgroundColor: 'var(--ms-surface-subtle)',
                                        color: 'var(--ms-fg)',
                                      }}
                                    >
                                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                      <span>Restore row</span>
                                    </button>
                                  )}
                                  {row.reason_type === 'column_rule' && row.matched_rule && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleColumnRule(row.matched_rule!)}
                                      className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer"
                                      style={{
                                        borderColor: 'var(--ms-warning)',
                                        backgroundColor: 'var(--ms-warning-soft)',
                                        color: 'var(--ms-warning)',
                                      }}
                                    >
                                      <X className="h-3 w-3" aria-hidden="true" />
                                      <span>Remove rule</span>
                                    </button>
                                  )}
                                  {row.reason_type === 'manual' && !row.is_manual_explicit && (
                                    <span className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                                      Via range
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}

                  {/* Pagination Footer */}
                  {preview && totalSheetRows > PREVIEW_PAGE_SIZE && (
                    <div
                      className="flex items-center justify-between border-t px-4 py-2 text-xs"
                      style={{
                        backgroundColor: 'var(--ms-surface-subtle)',
                        borderColor: 'var(--ms-border)',
                        color: 'var(--ms-fg-muted)',
                      }}
                    >
                      <span className="ms-mono">
                        Rows {pageStartRow}–{pageEndRow} of {totalSheetRows}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={page <= 1 || loadingPreview}
                          onClick={() => handlePageChange(page - 1)}
                          className="flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                          style={{
                            borderColor: 'var(--ms-border-strong)',
                            backgroundColor: 'var(--ms-surface)',
                            color: 'var(--ms-fg)',
                          }}
                        >
                          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Prev</span>
                        </button>
                        <span className="ms-mono text-[11px]">
                          Page {page} / {totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={page >= totalPages || loadingPreview}
                          onClick={() => handlePageChange(page + 1)}
                          className="flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                          style={{
                            borderColor: 'var(--ms-border-strong)',
                            backgroundColor: 'var(--ms-surface)',
                            color: 'var(--ms-fg)',
                          }}
                        >
                          <span>Next</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </main>

      {/* Fixed-position Cell Action Popover (escapes overflow containers cleanly) */}
      {cellPopover && popoverRuleInfo && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Cell cleanup actions"
          className="fixed z-50 w-72 rounded-md border p-3 shadow-lg"
          style={{
            top: cellPopover.top,
            left: cellPopover.left,
            backgroundColor: 'var(--ms-surface)',
            borderColor: 'var(--ms-border-strong)',
            color: 'var(--ms-fg)',
          }}
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ms-fg-muted)' }}>
                Row {cellPopover.rowNumber} · {cellPopover.columnHeader}
              </div>
              <div className="ms-mono mt-0.5 truncate text-xs font-semibold" style={{ color: 'var(--ms-fg)' }}>
                {popoverRuleInfo.displayValue}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCellPopover(null)}
              aria-label="Close cell menu"
              className="rounded p-0.5 cursor-pointer"
              style={{ color: 'var(--ms-fg-muted)' }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                handleToggleColumnRule(popoverRuleInfo.candidateRule);
                setCellPopover(null);
              }}
              className="flex w-full items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-left text-xs font-medium transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: popoverRuleInfo.isActive
                  ? 'var(--ms-danger-soft)'
                  : 'var(--ms-warning-soft)',
                borderColor: popoverRuleInfo.isActive ? 'var(--ms-danger)' : 'var(--ms-warning)',
                color: popoverRuleInfo.isActive ? 'var(--ms-danger)' : 'var(--ms-warning)',
              }}
            >
              <span className="flex items-center gap-1.5 truncate">
                <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {popoverRuleInfo.isActive ? 'Remove ignore rule' : 'Ignore matching rows'}
                </span>
              </span>
              <span className="ms-mono shrink-0 text-[10px] font-semibold">
                {popoverRuleInfo.matchingCount}r
              </span>
            </button>

            {cellPopover.region && (
              <div
                className="rounded border p-2"
                style={{
                  backgroundColor: 'var(--ms-ground)',
                  borderColor: 'var(--ms-border)',
                }}
              >
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase" style={{ color: 'var(--ms-fg-muted)' }}>
                  <span>Merged Region {cellPopover.region.id}</span>
                  <span>{cellPopover.region.direction}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['fill', 'keep_blank', 'ignore_row'] as const).map((action) => (
                    <button
                      key={action}
                      type="button"
                      onClick={() => {
                        handleRegionOverrideFromPopover(cellPopover.region!.id, action);
                        setCellPopover(null);
                      }}
                      className="rounded border px-1.5 py-1 text-[10px] font-medium cursor-pointer"
                      style={{
                        borderColor: 'var(--ms-border-strong)',
                        backgroundColor: 'var(--ms-surface)',
                        color: 'var(--ms-fg)',
                      }}
                    >
                      {action === 'fill' ? 'Fill' : action === 'keep_blank' ? 'Blank' : 'Ignore'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                handleHeaderRowChange(cellPopover.rowNumber);
                setCellPopover(null);
              }}
              className="flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-xs transition-colors duration-150 cursor-pointer"
              style={{
                borderColor: 'var(--ms-border)',
                backgroundColor: 'var(--ms-ground)',
                color: 'var(--ms-fg-muted)',
              }}
            >
              <span>Set row {cellPopover.rowNumber} as Header Row</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
