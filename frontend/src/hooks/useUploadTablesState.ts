import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient } from '../api/client';
import type { SelectedSourceTable, UploadedSourceFile } from '../types/domain';
import { toErrorMessage } from '../utils/jsonCompare';
import {
  createInitialTableEntry,
  makeTableId,
  MAX_XLSX_UPLOAD_BYTES,
  partitionXlsxUploads,
  resolvePostUploadSelection,
} from '../utils/uploadTables';
import type { FocusedSheet } from '../utils/uploadTables';
import { getInitialFocus, PREVIEW_PAGE_SIZE, useSheetPreview } from './useSheetPreview';
import { useStep2ProfileAutoMatch } from './useStep2ProfileAutoMatch';
import type { ProfileRulesNotice } from './useStep2ProfileAutoMatch';
import { useTableCleanupRules } from './useTableCleanupRules';
import type { CellPopoverState } from './useTableCleanupRules';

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

  const applyUploadedBatch = useCallback(
    (uploaded: UploadedSourceFile[]) => {
      onUploadedFilesChange([...uploadedFiles, ...uploaded]);
      const { initialTable, nextFocus } = resolvePostUploadSelection(
        uploaded,
        selectedTables.length > 0,
        Boolean(sheetPreview.focused),
      );
      if (initialTable) commitSelectedTables([initialTable]);
      if (nextFocus) sheetPreview.setFocused(nextFocus);
      setNotice(`Uploaded ${uploaded.length} Source File${uploaded.length === 1 ? '' : 's'}.`);
    },
    [commitSelectedTables, onUploadedFilesChange, selectedTables.length, sheetPreview, uploadedFiles],
  );

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;
      setError(null);
      setNotice(null);

      const { valid, errorMessage } = partitionXlsxUploads(incoming, MAX_XLSX_UPLOAD_BYTES);
      if (errorMessage) setError(errorMessage);
      if (valid.length === 0) return;

      setUploading(true);
      try {
        const uploaded: UploadedSourceFile[] = [];
        for (const file of valid) {
          uploaded.push(await apiClient.uploadSourceFile(file));
        }
        applyUploadedBatch(uploaded);
      } catch (err) {
        setError(toErrorMessage(err, 'Failed to upload Source File.'));
      } finally {
        setUploading(false);
      }
    },
    [applyUploadedBatch],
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
      const newEntry = createInitialTableEntry(
        file,
        sheetName,
        rowCount,
        sheetPreview.preview,
        isFocused,
      );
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
        setError(toErrorMessage(err, 'Failed to remove Source File.'));
      }
    },
    [commitSelectedTables, onUploadedFilesChange, selectedTables, sheetPreview, uploadedFiles],
  );

  return useMemo(
    () => ({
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
    }),
    [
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
    ],
  );
}
