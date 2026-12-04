import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { apiClient } from '../api/client';
import type {
  SelectedSourceTable,
  SheetPreview,
  UploadedSourceFile,
} from '../types/domain';
import { toErrorMessage } from '../utils/jsonCompare';
import {
  computePreviewMetrics,
  getInitialFocus,
  makeTableId,
  syncTableWithPreview,
} from '../utils/uploadTables';
import type { FocusedSheet } from '../utils/uploadTables';

export type { FocusedSheet };
export { getInitialFocus, makeTableId };

export const PREVIEW_PAGE_SIZE = 50;

function fetchPreviewPage(target: FocusedSheet, headerRow: number, targetPage: number) {
  return targetPage === 1
    ? apiClient.previewSheet(target.upload_id, target.sheet, headerRow)
    : apiClient.previewSheet(
        target.upload_id,
        target.sheet,
        headerRow,
        targetPage,
        PREVIEW_PAGE_SIZE,
      );
}

function toFocusedTarget(
  uploadId: string | null,
  filename: string | null,
  sheet: string | null,
): FocusedSheet | null {
  return uploadId && filename && sheet ? { upload_id: uploadId, filename, sheet } : null;
}

function isValidPositiveInt(value: number): boolean {
  return !Number.isNaN(value) && value >= 1;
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
        const data = await fetchPreviewPage(target, headerRow, targetPage);
        const tableId = makeTableId(target.upload_id, target.sheet);
        loadedSheetKeyRef.current = tableId;
        setPreview(data);
        setHeaderRowInput(String(data.header_row));
        setPage(data.page ?? targetPage);

        const currentSelected = selectedTablesRef.current;
        const synced = syncTableWithPreview(currentSelected, tableId, data);
        if (synced !== currentSelected) {
          commitSelectedTables(synced);
        }
      } catch (err) {
        onError(toErrorMessage(err, 'Failed to load Source Table preview.'));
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
    const target = toFocusedTarget(focusedUploadId, focusedFilename, focusedSheet);
    if (!target) {
      loadedSheetKeyRef.current = null;
      setPreview(null);
      return;
    }
    const targetKey = makeTableId(target.upload_id, target.sheet);
    if (loadedSheetKeyRef.current === targetKey) return;

    const existing = selectedTablesRef.current.find((t) => t.id === targetKey);
    const row = existing?.header_row ?? 1;
    setHeaderRowInput(String(row));
    setPage(1);
    setActiveTab('grid');
    void loadPreview(target, row, 1);
  }, [focusedUploadId, focusedFilename, focusedSheet, loadPreview, selectedTablesRef]);

  const handleHeaderRowChange = useCallback(
    (nextRow: number) => {
      if (!focused || !isValidPositiveInt(nextRow)) return;
      setHeaderRowInput(String(nextRow));
      setPage(1);
      void loadPreview(focused, nextRow, 1);
    },
    [focused, loadPreview],
  );

  const handlePageChange = useCallback(
    (nextPage: number) => {
      if (!focused || !isValidPositiveInt(nextPage)) return;
      void loadPreview(focused, preview?.header_row ?? 1, nextPage);
    },
    [focused, loadPreview, preview?.header_row],
  );

  /** Adopts an already-fetched preview for `target`, so focusing it does not refetch. */
  const seedPreview = useCallback((target: FocusedSheet, data: SheetPreview) => {
    loadedSheetKeyRef.current = makeTableId(target.upload_id, target.sheet);
    setPreview(data);
    setHeaderRowInput(String(data.header_row));
    setPage(data.page ?? 1);
    setActiveTab('grid');
  }, []);

  const resetLoadedSheetKey = useCallback(() => {
    loadedSheetKeyRef.current = null;
  }, []);

  const metrics = useMemo(
    () => computePreviewMetrics(preview, page, PREVIEW_PAGE_SIZE),
    [preview, page],
  );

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
      maxColumns: metrics.maxColumns,
      mergedRegions: metrics.mergedRegions,
      totalSheetRows: metrics.totalSheetRows,
      totalPages: metrics.totalPages,
      pageStartRow: metrics.pageStartRow,
      pageEndRow: metrics.pageEndRow,
      seedPreview,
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
      metrics,
      seedPreview,
      resetLoadedSheetKey,
      handleHeaderRowChange,
      handlePageChange,
    ],
  );
}
