import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { apiClient } from '../api/client';
import type {
  SelectedSourceTable,
  SheetPreview,
  UploadedSourceFile,
} from '../types/domain';
import { createDefaultIgnoreRules, createDefaultMergeRules } from '../utils/tableCleanup';
import { makeTableId } from '../utils/uploadTables';
import type { FocusedSheet } from '../utils/uploadTables';

export type { FocusedSheet };
export { makeTableId };

export const PREVIEW_PAGE_SIZE = 50;

export function getInitialFocus(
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

interface UseSheetPreviewOptions {
  uploadedFiles: UploadedSourceFile[];
  selectedTables: SelectedSourceTable[];
  selectedTablesRef: MutableRefObject<SelectedSourceTable[]>;
  commitSelectedTables: (next: SelectedSourceTable[]) => void;
  onError: (message: string | null) => void;
}

export function useSheetPreview({
  uploadedFiles,
  selectedTables,
  selectedTablesRef,
  commitSelectedTables,
  onError,
}: UseSheetPreviewOptions) {
  const [focused, setFocused] = useState<FocusedSheet | null>(() =>
    getInitialFocus(selectedTables, uploadedFiles),
  );
  const [preview, setPreview] = useState<SheetPreview | null>(null);
  const [headerRowInput, setHeaderRowInput] = useState<string>('1');
  const [page, setPage] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<'grid' | 'ignored'>('grid');
  const [loadingPreview, setLoadingPreview] = useState(false);

  const loadedSheetKeyRef = useRef<string | null>(null);

  const loadPreview = useCallback(
    async (target: FocusedSheet, headerRow: number, targetPage = 1) => {
      setLoadingPreview(true);
      onError(null);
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
        const tableId = makeTableId(target.upload_id, target.sheet);
        loadedSheetKeyRef.current = tableId;
        setPreview(data);
        setHeaderRowInput(String(data.header_row));
        setPage(data.page ?? targetPage);

        const currentSelected = selectedTablesRef.current;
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
          commitSelectedTables(updated);
        }
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Failed to load Source Table preview.');
      } finally {
        setLoadingPreview(false);
      }
    },
    [commitSelectedTables, onError, selectedTablesRef],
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
    void loadPreview(
      { upload_id: focusedUploadId, filename: focusedFilename, sheet: focusedSheet },
      row,
      1,
    );
  }, [focusedUploadId, focusedFilename, focusedSheet, loadPreview, selectedTablesRef]);

  const handleHeaderRowChange = useCallback(
    (nextRow: number) => {
      if (!focused || Number.isNaN(nextRow) || nextRow < 1) return;
      setHeaderRowInput(String(nextRow));
      setPage(1);
      void loadPreview(focused, nextRow, 1);
    },
    [focused, loadPreview],
  );

  const handlePageChange = useCallback(
    (nextPage: number) => {
      if (!focused || nextPage < 1) return;
      void loadPreview(focused, preview?.header_row ?? 1, nextPage);
    },
    [focused, loadPreview, preview?.header_row],
  );

  const resetLoadedSheetKey = useCallback(() => {
    loadedSheetKeyRef.current = null;
  }, []);

  const maxColumns = useMemo(
    () =>
      preview
        ? Math.max(preview.headers.length, ...preview.raw_rows.map((r) => r.cells.length), 1)
        : 0,
    [preview],
  );
  const mergedRegions = useMemo(() => preview?.merged_regions ?? [], [preview]);
  const totalSheetRows = preview?.total_sheet_rows ?? preview?.raw_rows.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalSheetRows / PREVIEW_PAGE_SIZE));
  const pageStartRow = totalSheetRows === 0 ? 0 : (page - 1) * PREVIEW_PAGE_SIZE + 1;
  const pageEndRow = Math.min(totalSheetRows, page * PREVIEW_PAGE_SIZE);

  return useMemo(
    () => ({
      focused,
      setFocused,
      preview,
      setPreview,
      headerRowInput,
      setHeaderRowInput,
      page,
      activeTab,
      setActiveTab,
      loadingPreview,
      maxColumns,
      mergedRegions,
      totalSheetRows,
      totalPages,
      pageStartRow,
      pageEndRow,
      resetLoadedSheetKey,
      handleHeaderRowChange,
      handlePageChange,
    }),
    [
      focused,
      setFocused,
      preview,
      setPreview,
      headerRowInput,
      setHeaderRowInput,
      page,
      activeTab,
      setActiveTab,
      loadingPreview,
      maxColumns,
      mergedRegions,
      totalSheetRows,
      totalPages,
      pageStartRow,
      pageEndRow,
      resetLoadedSheetKey,
      handleHeaderRowChange,
      handlePageChange,
    ],
  );
}

