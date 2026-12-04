import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SelectedSourceTable, UploadedSourceFile } from '../types/domain';
import {
  makeTableId,
  MAX_XLSX_UPLOAD_BYTES,
  toggleSheetInTables,
} from '../utils/uploadTables';
import type { FocusedSheet } from '../utils/uploadTables';
import { PREVIEW_PAGE_SIZE, useSheetPreview } from './useSheetPreview';
import { useStep2ProfileAutoMatch } from './useStep2ProfileAutoMatch';
import type { ProfileRulesNotice } from './useStep2ProfileAutoMatch';
import { useTableCleanupRules } from './useTableCleanupRules';
import type { CellPopoverState } from './useTableCleanupRules';
import { useUploadFileActions } from './useUploadFileActions';

export { makeTableId, MAX_XLSX_UPLOAD_BYTES, PREVIEW_PAGE_SIZE };
export type { CellPopoverState, FocusedSheet, ProfileRulesNotice };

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
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedTablesRef = useRef(selectedTables);
  useEffect(() => {
    selectedTablesRef.current = selectedTables;
  }, [selectedTables]);

  const uploadedFilesRef = useRef(uploadedFiles);
  useEffect(() => {
    uploadedFilesRef.current = uploadedFiles;
  }, [uploadedFiles]);

  const commitUploadedFiles = useCallback(
    (next: UploadedSourceFile[]) => {
      uploadedFilesRef.current = next;
      onUploadedFilesChange(next);
    },
    [onUploadedFilesChange],
  );
  const getUploadedFiles = useCallback(() => uploadedFilesRef.current, []);
  const getSelectedTables = useCallback(() => selectedTablesRef.current, []);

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
      commitSelectedTables(current.map((t) => (t.id === focusedTableId ? updater(t) : t)));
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

  const { setFocused, setPreview, resetLoadedSheetKey, seedPreview } = sheetPreview;
  const clearPreview = useCallback(() => setPreview(null), [setPreview]);

  const focusedRef = useRef(sheetPreview.focused);
  useEffect(() => {
    focusedRef.current = sheetPreview.focused;
  }, [sheetPreview.focused]);
  const getFocused = useCallback(() => focusedRef.current, []);
  const commitFocused = useCallback(
    (next: FocusedSheet | null) => {
      focusedRef.current = next;
      setFocused(next);
    },
    [setFocused],
  );

  const fileActions = useUploadFileActions({
    getUploadedFiles,
    getSelectedTables,
    getFocused,
    onUploadedFilesChange: commitUploadedFiles,
    commitSelectedTables,
    onFocusedChange: commitFocused,
    onSeedFocusPreview: seedPreview,
    onClearPreview: clearPreview,
    onResetLoadedSheetKey: resetLoadedSheetKey,
    onError: setError,
    onNotice: setNotice,
  });

  const handleToggleSheet = useCallback(
    (file: UploadedSourceFile, sheetName: string, rowCount: number) => {
      const { nextTables, nextFocus } = toggleSheetInTables({
        selectedTables,
        file,
        sheetName,
        rowCount,
        focused: sheetPreview.focused,
        preview: sheetPreview.preview,
      });
      commitSelectedTables(nextTables);
      if (nextFocus) setFocused(nextFocus);
    },
    [commitSelectedTables, selectedTables, setFocused, sheetPreview.focused, sheetPreview.preview],
  );

  const handleFocusSheet = useCallback(
    (file: UploadedSourceFile, sheetName: string) => {
      setFocused({
        upload_id: file.upload_id,
        filename: file.filename,
        sheet: sheetName,
      });
    },
    [setFocused],
  );

  return useMemo(
    () => ({
      uploading: fileActions.uploading,
      dragging: fileActions.dragging,
      setDragging: fileActions.setDragging,
      error,
      notice,
      focusedTable,
      sheetPreview,
      cleanup,
      profileMatch,
      handleFiles: fileActions.handleFiles,
      handleToggleSheet,
      handleFocusSheet,
      handleRemoveFile: fileActions.handleRemoveFile,
    }),
    [
      fileActions.uploading,
      fileActions.dragging,
      fileActions.setDragging,
      fileActions.handleFiles,
      fileActions.handleRemoveFile,
      error,
      notice,
      focusedTable,
      sheetPreview,
      cleanup,
      profileMatch,
      handleToggleSheet,
      handleFocusSheet,
    ],
  );
}
