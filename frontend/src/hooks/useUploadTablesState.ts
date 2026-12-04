import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient } from '../api/client';
import type { SelectedSourceTable, UploadedSourceFile } from '../types/domain';
import { createDefaultIgnoreRules, createDefaultMergeRules } from '../utils/tableCleanup';
import {
  getInitialFocus,
  makeTableId,
  PREVIEW_PAGE_SIZE,
  useSheetPreview,
} from './useSheetPreview';
import type { FocusedSheet } from './useSheetPreview';
import { useStep2ProfileAutoMatch } from './useStep2ProfileAutoMatch';
import type { ProfileRulesNotice } from './useStep2ProfileAutoMatch';
import { useTableCleanupRules } from './useTableCleanupRules';
import type { CellPopoverState } from './useTableCleanupRules';

export { makeTableId, PREVIEW_PAGE_SIZE };
export type { CellPopoverState, FocusedSheet, ProfileRulesNotice };

export const MAX_XLSX_UPLOAD_BYTES = 25 * 1024 * 1024;

function isXlsx(file: File): boolean {
  return file.name.toLowerCase().endsWith('.xlsx');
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
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedTablesRef = useRef(selectedTables);
  useEffect(() => {
    selectedTablesRef.current = selectedTables;
  }, [selectedTables]);

  const commitSelectedTables = useCallback(
    (next: SelectedSourceTable[]) => {
      selectedTablesRef.current = next;
      onSelectedTablesChange(next);
    },
    [onSelectedTablesChange],
  );

  const sheetPreview = useSheetPreview({
    uploadedFiles,
    selectedTables,
    selectedTablesRef,
    commitSelectedTables,
    onError: setError,
  });

  const focusedTableId = sheetPreview.focused
    ? makeTableId(sheetPreview.focused.upload_id, sheetPreview.focused.sheet)
    : null;
  const focusedTable = useMemo(
    () => selectedTables.find((t) => t.id === focusedTableId) ?? null,
    [selectedTables, focusedTableId],
  );

  const updateFocusedTable = useCallback(
    (updater: (table: SelectedSourceTable) => SelectedSourceTable) => {
      if (!focusedTableId) return;
      const current = selectedTablesRef.current;
      if (!current.some((t) => t.id === focusedTableId)) return;
      const next = current.map((t) => (t.id === focusedTableId ? updater(t) : t));
      commitSelectedTables(next);
    },
    [commitSelectedTables, focusedTableId],
  );

  const cleanup = useTableCleanupRules({
    focusedTableId,
    focusedTable,
    preview: sheetPreview.preview,
    mergedRegions: sheetPreview.mergedRegions,
    maxColumns: sheetPreview.maxColumns,
    updateFocusedTable,
    onHeaderRowChange: sheetPreview.handleHeaderRowChange,
  });

  const profileMatch = useStep2ProfileAutoMatch({
    selectedSchemaId,
    focusedTableId,
    isFocusedTableSelected: Boolean(focusedTable),
    previewHeaders: sheetPreview.preview?.headers ?? null,
    updateFocusedTable,
    onMergeRulesChange: cleanup.handleMergeRulesChange,
  });

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;
      setError(null);
      setNotice(null);

      const invalid = incoming.filter((f) => !isXlsx(f));
      const oversized = incoming.filter((f) => isXlsx(f) && f.size > MAX_XLSX_UPLOAD_BYTES);
      const valid = incoming.filter((f) => isXlsx(f) && f.size <= MAX_XLSX_UPLOAD_BYTES);
      if (invalid.length > 0) {
        const names = invalid.map((f) => `"${f.name}"`).join(', ');
        setError(`Only .xlsx Source Files are supported. Rejected: ${names}.`);
      } else if (oversized.length > 0) {
        const names = oversized.map((f) => `"${f.name}"`).join(', ');
        setError(`Source Files must be 25 MiB or smaller. Rejected: ${names}.`);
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
          commitSelectedTables([table]);
          sheetPreview.setFocused({
            upload_id: firstFile.upload_id,
            filename: firstFile.filename,
            sheet: firstSheet.name,
          });
        } else if (!sheetPreview.focused && firstFile && firstSheet) {
          sheetPreview.setFocused({
            upload_id: firstFile.upload_id,
            filename: firstFile.filename,
            sheet: firstSheet.name,
          });
        }
        setNotice(`Uploaded ${uploaded.length} Source File${uploaded.length === 1 ? '' : 's'}.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to upload Source File.');
      } finally {
        setUploading(false);
      }
    },
    [commitSelectedTables, onUploadedFilesChange, selectedTables.length, sheetPreview, uploadedFiles],
  );

  const handleToggleSheet = useCallback(
    (file: UploadedSourceFile, sheetName: string, rowCount: number) => {
      const id = makeTableId(file.upload_id, sheetName);
      if (selectedTables.some((t) => t.id === id)) {
        commitSelectedTables(selectedTables.filter((t) => t.id !== id));
        return;
      }
      const isFocused =
        sheetPreview.focused?.upload_id === file.upload_id &&
        sheetPreview.focused?.sheet === sheetName;
      const newEntry: SelectedSourceTable = {
        id,
        upload_id: file.upload_id,
        filename: file.filename,
        sheet: sheetName,
        header_row: isFocused && sheetPreview.preview ? sheetPreview.preview.header_row : 1,
        headers: isFocused && sheetPreview.preview ? sheetPreview.preview.headers : [],
        total_rows: isFocused && sheetPreview.preview ? sheetPreview.preview.total_rows : rowCount,
        merged_regions:
          isFocused && sheetPreview.preview ? sheetPreview.preview.merged_regions ?? [] : [],
        merge_rules: createDefaultMergeRules(),
        ignore_rules: createDefaultIgnoreRules(),
      };
      commitSelectedTables([...selectedTables, newEntry]);
      sheetPreview.setFocused({
        upload_id: file.upload_id,
        filename: file.filename,
        sheet: sheetName,
      });
    },
    [commitSelectedTables, selectedTables, sheetPreview],
  );

  const handleFocusSheet = useCallback(
    (file: UploadedSourceFile, sheetName: string) => {
      sheetPreview.setFocused({
        upload_id: file.upload_id,
        filename: file.filename,
        sheet: sheetName,
      });
    },
    [sheetPreview],
  );

  const handleRemoveFile = useCallback(
    async (file: UploadedSourceFile) => {
      setError(null);
      setNotice(null);
      try {
        await apiClient.deleteSourceFile(file.upload_id);
        const nextFiles = uploadedFiles.filter((f) => f.upload_id !== file.upload_id);
        const nextSelected = selectedTables.filter((t) => t.upload_id !== file.upload_id);
        onUploadedFilesChange(nextFiles);
        commitSelectedTables(nextSelected);
        if (sheetPreview.focused?.upload_id === file.upload_id) {
          sheetPreview.resetLoadedSheetKey();
          const nextFocus = getInitialFocus(nextSelected, nextFiles);
          sheetPreview.setFocused(nextFocus);
          if (!nextFocus) sheetPreview.setPreview(null);
        }
        setNotice(`Removed "${file.filename}".`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to remove Source File.');
      }
    },
    [commitSelectedTables, onUploadedFilesChange, selectedTables, sheetPreview, uploadedFiles],
  );

  return {
    uploading,
    dragging,
    setDragging,
    error,
    notice,
    focusedTable,
    sheetPreview,
    cleanup,
    profileMatch,
    handleFiles,
    handleToggleSheet,
    handleFocusSheet,
    handleRemoveFile,
  };
}
