import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { apiClient } from '../api/client';
import { useUploadTablesState } from '../hooks/useUploadTablesState';
import type { SelectedSourceTable, SheetPreview, UploadedSourceFile } from '../types/domain';

const file = (id: string): UploadedSourceFile => ({
  upload_id: id,
  filename: `${id}.xlsx`,
  sheets: [{ name: 'S', row_count: 1 }],
});
const FILE_C = file('up-c');
const FILE_A = file('up-a');
const FILE_B = file('up-b');

const table = (f: UploadedSourceFile): SelectedSourceTable => ({
  id: `${f.upload_id}::S`,
  upload_id: f.upload_id,
  filename: f.filename,
  sheet: 'S',
  header_row: 1,
  headers: ['H'],
  total_rows: 1,
});

const preview = (uploadId: string): SheetPreview => ({
  upload_id: uploadId,
  sheet: 'S',
  header_row: 1,
  headers: ['H'],
  raw_rows: [],
  total_rows: 1,
  merged_regions: [],
});

describe('useUploadTablesState focus consistency', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps the batch focus when a pending removal of the previously focused file resolves in the same tick', async () => {
    vi.spyOn(apiClient, 'previewSheet').mockImplementation(async (id: string) => preview(id));
    vi.spyOn(apiClient, 'uploadSourceFile').mockResolvedValue(FILE_B);
    let releaseDelete: () => void = () => {};
    vi.spyOn(apiClient, 'deleteSourceFile').mockImplementation(
      () => new Promise<void>((resolve) => (releaseDelete = resolve)),
    );

    const { result } = renderHook(() => {
      const [files, setFiles] = useState<UploadedSourceFile[]>([FILE_C, FILE_A]);
      const [tables, setTables] = useState<SelectedSourceTable[]>([table(FILE_C), table(FILE_A)]);
      return useUploadTablesState({
        uploadedFiles: files,
        selectedTables: tables,
        onUploadedFilesChange: setFiles,
        // Resolve the pending DELETE synchronously inside the batch commit, so its continuation
        // runs after the batch set focus but before React re-renders.
        onSelectedTablesChange: (next) => {
          setTables(next);
          if (next.some((t) => t.upload_id === 'up-b')) releaseDelete();
        },
      });
    });

    // Focus the file that is about to be removed.
    act(() => result.current.handleFocusSheet(FILE_A, 'S'));
    await waitFor(() => expect(result.current.sheetPreview.focused?.upload_id).toBe('up-a'));

    await act(async () => {
      void result.current.handleRemoveFile(FILE_A);
      await result.current.handleFiles([
        new File(['x'], 'up-b.xlsx', {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      ]);
    });

    await waitFor(() => expect(result.current.sheetPreview.focused?.upload_id).toBe('up-b'));
  });
});
