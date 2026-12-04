import { useCallback, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import type { SelectedSourceTable, SheetPreview, UploadedSourceFile } from '../types/domain';
import { mapSettledWithConcurrency } from '../utils/asyncPool';
import { toErrorMessage } from '../utils/jsonCompare';
import {
  MAX_XLSX_UPLOAD_BYTES,
  partitionXlsxUploads,
  removeFileFromTables,
  getAutoSelectCandidates,
  makeTableId,
  resolveBatchSelection,
} from '../utils/uploadTables';
import type { FocusedSheet } from '../utils/uploadTables';

interface UseUploadFileActionsOptions {
  /** Latest values at call time, so async batch commits never overwrite concurrent edits. */
  getUploadedFiles: () => UploadedSourceFile[];
  getSelectedTables: () => SelectedSourceTable[];
  getFocused: () => FocusedSheet | null;
  onUploadedFilesChange: (next: UploadedSourceFile[]) => void;
  commitSelectedTables: (next: SelectedSourceTable[]) => void;
  onFocusedChange: (next: FocusedSheet | null) => void;
  /** Hands the focus sheet's already-fetched preview to the preview pane (avoids a refetch). */
  onSeedFocusPreview: (target: FocusedSheet, preview: SheetPreview) => void;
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

const PREVIEW_CONCURRENCY = 3;

/**
 * Preview every auto-selected first sheet (bounded concurrency) so merged regions are known
 * before the user can advance. Failed previews are simply absent from the result.
 */
async function loadAutoSelectPreviews(
  uploaded: UploadedSourceFile[],
): Promise<Map<string, SheetPreview>> {
  const candidates = getAutoSelectCandidates(uploaded);
  const results = await mapSettledWithConcurrency(candidates, PREVIEW_CONCURRENCY, (f) =>
    apiClient.previewSheet(f.upload_id, f.sheets[0].name, 1),
  );
  const previews = new Map<string, SheetPreview>();
  results.forEach((result, index) => {
    if (result.status !== 'fulfilled') return;
    const file = candidates[index];
    previews.set(makeTableId(file.upload_id, file.sheets[0].name), result.value);
  });
  return previews;
}

function formatUploadedFilesNotice(count: number): string {
  return `Uploaded ${count} Source File${count === 1 ? '' : 's'}.`;
}

type UploadBatchOptions = Pick<
  UseUploadFileActionsOptions,
  | 'getUploadedFiles'
  | 'getSelectedTables'
  | 'onUploadedFilesChange'
  | 'commitSelectedTables'
  | 'onFocusedChange'
  | 'onSeedFocusPreview'
  | 'onNotice'
  | 'onError'
>;

function applyUploadedBatchState(
  uploaded: UploadedSourceFile[],
  previews: ReadonlyMap<string, SheetPreview>,
  opts: UploadBatchOptions,
): void {
  opts.onUploadedFilesChange([...opts.getUploadedFiles(), ...uploaded]);
  const currentTables = opts.getSelectedTables();
  const { nextTables, nextFocus, unselectedFilenames } = resolveBatchSelection({
    uploaded,
    existingTables: currentTables,
    previews,
  });
  if (nextTables.length !== currentTables.length) opts.commitSelectedTables(nextTables);
  if (nextFocus) {
    const focusPreview = previews.get(makeTableId(nextFocus.upload_id, nextFocus.sheet));
    if (focusPreview) opts.onSeedFocusPreview(nextFocus, focusPreview);
    opts.onFocusedChange(nextFocus);
  }
  opts.onNotice(formatUploadedFilesNotice(uploaded.length));
  if (unselectedFilenames.length > 0) {
    const names = unselectedFilenames.map((n) => `"${n}"`).join(', ');
    opts.onError(`Could not preview the first Source Table of ${names}. Select it manually.`);
  }
}

type RemoveFileOptions = Pick<
  UseUploadFileActionsOptions,
  | 'getUploadedFiles'
  | 'getSelectedTables'
  | 'getFocused'
  | 'onUploadedFilesChange'
  | 'commitSelectedTables'
  | 'onResetLoadedSheetKey'
  | 'onFocusedChange'
  | 'onClearPreview'
  | 'onNotice'
>;

function applyRemovedFileState(file: UploadedSourceFile, opts: RemoveFileOptions): void {
  const { nextFiles, nextTables, focusChanged, nextFocus } = removeFileFromTables({
    uploadedFiles: opts.getUploadedFiles(),
    selectedTables: opts.getSelectedTables(),
    focused: opts.getFocused(),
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
  getUploadedFiles,
  getSelectedTables,
  getFocused,
  onUploadedFilesChange,
  commitSelectedTables,
  onFocusedChange,
  onSeedFocusPreview,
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
          const previews = await loadAutoSelectPreviews(uploaded);
          applyUploadedBatchState(uploaded, previews, {
            getUploadedFiles,
            getSelectedTables,
            onUploadedFilesChange,
            commitSelectedTables,
            onFocusedChange,
            onSeedFocusPreview,
            onNotice,
            onError,
          });
        },
        'Failed to upload Source File.',
        setUploading,
        false,
      );
    },
    [
      commitSelectedTables,
      getSelectedTables,
      getUploadedFiles,
      onError,
      onFocusedChange,
      onNotice,
      onSeedFocusPreview,
      onUploadedFilesChange,
      runFileAction,
    ],
  );

  const handleRemoveFile = useCallback(
    async (file: UploadedSourceFile) => {
      await runFileAction(async () => {
        await apiClient.deleteSourceFile(file.upload_id);
        applyRemovedFileState(file, {
          getUploadedFiles,
          getSelectedTables,
          getFocused,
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
      getFocused,
      getSelectedTables,
      getUploadedFiles,
      onClearPreview,
      onFocusedChange,
      onNotice,
      onResetLoadedSheetKey,
      onUploadedFilesChange,
      runFileAction,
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
