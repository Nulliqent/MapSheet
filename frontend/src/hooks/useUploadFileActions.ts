import { useCallback, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import type { SelectedSourceTable, UploadedSourceFile } from '../types/domain';
import { toErrorMessage } from '../utils/jsonCompare';
import {
  MAX_XLSX_UPLOAD_BYTES,
  partitionXlsxUploads,
  removeFileFromTables,
  resolvePostUploadSelection,
} from '../utils/uploadTables';
import type { FocusedSheet } from '../utils/uploadTables';

interface UseUploadFileActionsOptions {
  uploadedFiles: UploadedSourceFile[];
  selectedTables: SelectedSourceTable[];
  focused: FocusedSheet | null;
  onUploadedFilesChange: (next: UploadedSourceFile[]) => void;
  commitSelectedTables: (next: SelectedSourceTable[]) => void;
  onFocusedChange: (next: FocusedSheet | null) => void;
  onClearPreview: () => void;
  onResetLoadedSheetKey: () => void;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
}

export function useUploadFileActions({
  uploadedFiles,
  selectedTables,
  focused,
  onUploadedFilesChange,
  commitSelectedTables,
  onFocusedChange,
  onClearPreview,
  onResetLoadedSheetKey,
  onError,
  onNotice,
}: UseUploadFileActionsOptions) {
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const applyUploadedBatch = useCallback(
    (uploaded: UploadedSourceFile[]) => {
      onUploadedFilesChange([...uploadedFiles, ...uploaded]);
      const { initialTable, nextFocus } = resolvePostUploadSelection(
        uploaded,
        selectedTables.length > 0,
        Boolean(focused),
      );
      if (initialTable) commitSelectedTables([initialTable]);
      if (nextFocus) onFocusedChange(nextFocus);
      onNotice(`Uploaded ${uploaded.length} Source File${uploaded.length === 1 ? '' : 's'}.`);
    },
    [
      commitSelectedTables,
      focused,
      onFocusedChange,
      onNotice,
      onUploadedFilesChange,
      selectedTables.length,
      uploadedFiles,
    ],
  );

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;
      onError(null);
      onNotice(null);

      const { valid, errorMessage } = partitionXlsxUploads(incoming, MAX_XLSX_UPLOAD_BYTES);
      if (errorMessage) onError(errorMessage);
      if (valid.length === 0) return;

      setUploading(true);
      try {
        const uploaded: UploadedSourceFile[] = [];
        for (const file of valid) {
          uploaded.push(await apiClient.uploadSourceFile(file));
        }
        applyUploadedBatch(uploaded);
      } catch (err) {
        onError(toErrorMessage(err, 'Failed to upload Source File.'));
      } finally {
        setUploading(false);
      }
    },
    [applyUploadedBatch, onError, onNotice],
  );

  const handleRemoveFile = useCallback(
    async (file: UploadedSourceFile) => {
      onError(null);
      onNotice(null);
      try {
        await apiClient.deleteSourceFile(file.upload_id);
        const { nextFiles, nextTables, focusChanged, nextFocus } = removeFileFromTables({
          uploadedFiles,
          selectedTables,
          focused,
          uploadId: file.upload_id,
        });
        onUploadedFilesChange(nextFiles);
        commitSelectedTables(nextTables);
        if (focusChanged) {
          onResetLoadedSheetKey();
          onFocusedChange(nextFocus);
          if (!nextFocus) onClearPreview();
        }
        onNotice(`Removed "${file.filename}".`);
      } catch (err) {
        onError(toErrorMessage(err, 'Failed to remove Source File.'));
      }
    },
    [
      commitSelectedTables,
      focused,
      onClearPreview,
      onError,
      onFocusedChange,
      onNotice,
      onResetLoadedSheetKey,
      onUploadedFilesChange,
      selectedTables,
      uploadedFiles,
    ],
  );

  return useMemo(
    () => ({
      uploading,
      dragging,
      setDragging,
      handleFiles,
      handleRemoveFile,
    }),
    [uploading, dragging, setDragging, handleFiles, handleRemoveFile],
  );
}
