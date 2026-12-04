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

async function uploadValidSourceFiles(valid: File[]): Promise<UploadedSourceFile[]> {
  const uploaded: UploadedSourceFile[] = [];
  for (const file of valid) {
    uploaded.push(await apiClient.uploadSourceFile(file));
  }
  return uploaded;
}

function formatUploadedFilesNotice(count: number): string {
  return `Uploaded ${count} Source File${count === 1 ? '' : 's'}.`;
}

type UploadBatchOptions = Pick<
  UseUploadFileActionsOptions,
  | 'uploadedFiles'
  | 'selectedTables'
  | 'focused'
  | 'onUploadedFilesChange'
  | 'commitSelectedTables'
  | 'onFocusedChange'
  | 'onNotice'
>;

function applyUploadedBatchState(uploaded: UploadedSourceFile[], opts: UploadBatchOptions): void {
  opts.onUploadedFilesChange([...opts.uploadedFiles, ...uploaded]);
  const { initialTable, nextFocus } = resolvePostUploadSelection(
    uploaded,
    opts.selectedTables.length > 0,
    Boolean(opts.focused),
  );
  if (initialTable) opts.commitSelectedTables([initialTable]);
  if (nextFocus) opts.onFocusedChange(nextFocus);
  opts.onNotice(formatUploadedFilesNotice(uploaded.length));
}

type RemoveFileOptions = Pick<
  UseUploadFileActionsOptions,
  | 'uploadedFiles'
  | 'selectedTables'
  | 'focused'
  | 'onUploadedFilesChange'
  | 'commitSelectedTables'
  | 'onResetLoadedSheetKey'
  | 'onFocusedChange'
  | 'onClearPreview'
  | 'onNotice'
>;

function applyRemovedFileState(file: UploadedSourceFile, opts: RemoveFileOptions): void {
  const { nextFiles, nextTables, focusChanged, nextFocus } = removeFileFromTables({
    uploadedFiles: opts.uploadedFiles,
    selectedTables: opts.selectedTables,
    focused: opts.focused,
    uploadId: file.upload_id,
  });
  opts.onUploadedFilesChange(nextFiles);
  opts.commitSelectedTables(nextTables);
  if (focusChanged) {
    opts.onResetLoadedSheetKey();
    opts.onFocusedChange(nextFocus);
    if (!nextFocus) opts.onClearPreview();
  }
  opts.onNotice(`Removed "${file.filename}".`);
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

  const runFileAction = useCallback(
    async (
      action: () => Promise<void>,
      fallback: string,
      setPending?: (pending: boolean) => void,
      clearError = true,
    ) => {
      if (clearError) onError(null);
      onNotice(null);
      setPending?.(true);
      try {
        await action();
      } catch (err) {
        onError(toErrorMessage(err, fallback));
      } finally {
        setPending?.(false);
      }
    },
    [onError, onNotice],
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

      await runFileAction(
        async () => {
          const uploaded = await uploadValidSourceFiles(valid);
          applyUploadedBatchState(uploaded, {
            uploadedFiles,
            selectedTables,
            focused,
            onUploadedFilesChange,
            commitSelectedTables,
            onFocusedChange,
            onNotice,
          });
        },
        'Failed to upload Source File.',
        setUploading,
        false,
      );
    },
    [
      commitSelectedTables,
      focused,
      onError,
      onFocusedChange,
      onNotice,
      onUploadedFilesChange,
      runFileAction,
      selectedTables,
      uploadedFiles,
    ],
  );

  const handleRemoveFile = useCallback(
    async (file: UploadedSourceFile) => {
      await runFileAction(async () => {
        await apiClient.deleteSourceFile(file.upload_id);
        applyRemovedFileState(file, {
          uploadedFiles,
          selectedTables,
          focused,
          onUploadedFilesChange,
          commitSelectedTables,
          onResetLoadedSheetKey,
          onFocusedChange,
          onClearPreview,
          onNotice,
        });
      }, 'Failed to remove Source File.');
    },
    [
      commitSelectedTables,
      focused,
      onClearPreview,
      onFocusedChange,
      onNotice,
      onResetLoadedSheetKey,
      onUploadedFilesChange,
      runFileAction,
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
