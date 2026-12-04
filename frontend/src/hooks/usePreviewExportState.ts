import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { apiClient } from '../api/client';
import type {
  ExportMode,
  FieldMappingRule,
  IgnoredRowInfo,
  PreviewViewMode,
  SelectedSourceTable,
  SendToCompareTarget,
  Step4PreviewSettings,
  TableTransformInput,
  TargetSchema,
  TransformPreviewResponse,
} from '../types/domain';
import { toErrorMessage } from '../utils/jsonCompare';
import {
  buildTruncatedJsonPreview,
  filterPreviewRecords,
  formatPreviewJson,
  summarizePreviewMetrics,
  toTableTransformInputs,
} from '../utils/jsonPreview';
import {
  removeColumnRuleFromTables,
  removeManualRowFromTables,
} from '../utils/tableCleanup';
import { usePreviewExports } from './usePreviewExports';

const DEFAULT_PAGE_SIZE = 25;

export const DEFAULT_STEP4_SETTINGS: Step4PreviewSettings = {
  page: 1,
  viewMode: 'all',
  exportMode: 'fallback',
  pretty: true,
};

interface UsePreviewExportStateOptions {
  schema: TargetSchema | null;
  selectedTables: SelectedSourceTable[];
  tableMappings: Record<string, FieldMappingRule[]>;
  settings?: Step4PreviewSettings;
  onSettingsChange?: Dispatch<SetStateAction<Step4PreviewSettings>>;
  onSelectedTablesChange?: (next: SelectedSourceTable[]) => void;
  onSendToJsonCompare?: (
    jsonText: string,
    target: SendToCompareTarget,
    filename: string,
  ) => void;
}

export function usePreviewExportState({
  schema,
  selectedTables,
  tableMappings,
  settings,
  onSettingsChange,
  onSelectedTablesChange,
  onSendToJsonCompare,
}: UsePreviewExportStateOptions) {
  const [localSettings, setLocalSettings] = useState<Step4PreviewSettings>(DEFAULT_STEP4_SETTINGS);
  const activeSettings = settings ?? localSettings;
  const { page, viewMode, exportMode, pretty } = activeSettings;
  const onlyErrors = viewMode === 'errors';

  const [preview, setPreview] = useState<TransformPreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const applySettingsUpdate = useCallback(
    (updater: (prev: Step4PreviewSettings) => Step4PreviewSettings) => {
      const updateFn = onSettingsChange ?? setLocalSettings;
      updateFn(updater);
    },
    [onSettingsChange],
  );

  const setPage = useCallback(
    (next: number | ((prev: number) => number)) => {
      applySettingsUpdate((prev) => ({
        ...prev,
        page: typeof next === 'function' ? next(prev.page) : next,
      }));
    },
    [applySettingsUpdate],
  );

  const setExportMode = useCallback(
    (nextMode: ExportMode) => {
      applySettingsUpdate((prev) => ({ ...prev, exportMode: nextMode }));
    },
    [applySettingsUpdate],
  );

  const setPretty = useCallback(
    (nextPretty: boolean) => {
      applySettingsUpdate((prev) => ({ ...prev, pretty: nextPretty }));
    },
    [applySettingsUpdate],
  );

  const tableInputs: TableTransformInput[] = useMemo(
    () => toTableTransformInputs(selectedTables, tableMappings),
    [selectedTables, tableMappings],
  );

  useEffect(() => {
    if (!schema || tableInputs.length === 0) {
      setPreview(null);
      return;
    }
    let active = true;
    setLoading(true);
    setLoadError(null);
    apiClient
      .previewTransform({
        schema_id: schema.id,
        fields: schema.fields,
        tables: tableInputs,
        page,
        page_size: DEFAULT_PAGE_SIZE,
        only_errors: onlyErrors,
      })
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(toErrorMessage(err, 'Failed to load transform preview.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [schema, tableInputs, page, onlyErrors]);

  const previewJsonRecords = useMemo(
    () => filterPreviewRecords(preview, exportMode),
    [preview, exportMode],
  );

  const jsonPreviewText = useMemo(
    () => formatPreviewJson(previewJsonRecords, pretty),
    [previewJsonRecords, pretty],
  );
  const jsonPreview = useMemo(
    () => buildTruncatedJsonPreview(jsonPreviewText),
    [jsonPreviewText],
  );

  const metrics = useMemo(
    () => summarizePreviewMetrics(preview, page, onlyErrors, DEFAULT_PAGE_SIZE),
    [preview, page, onlyErrors],
  );

  const exportsState = usePreviewExports({
    schema,
    tableInputs,
    exportMode,
    pretty,
    totalRows: metrics.totalRows,
    onSendToJsonCompare,
  });

  const handleViewModeChange = useCallback(
    (nextMode: PreviewViewMode) => {
      applySettingsUpdate((prev) => ({ ...prev, viewMode: nextMode, page: 1 }));
    },
    [applySettingsUpdate],
  );

  const handleRestoreManualRow = useCallback(
    (item: IgnoredRowInfo) => {
      if (!onSelectedTablesChange) return;
      onSelectedTablesChange(
        removeManualRowFromTables(selectedTables, item.table_id, item.row_number),
      );
    },
    [onSelectedTablesChange, selectedTables],
  );

  const handleRemoveColumnRule = useCallback(
    (item: IgnoredRowInfo) => {
      if (!onSelectedTablesChange || !item.rule_column) return;
      onSelectedTablesChange(
        removeColumnRuleFromTables(
          selectedTables,
          item.table_id,
          item.rule_column,
          item.rule_value,
        ),
      );
    },
    [onSelectedTablesChange, selectedTables],
  );

  return useMemo(
    () => ({
      page,
      setPage,
      viewMode,
      onlyErrors,
      exportMode,
      setExportMode,
      pretty,
      setPretty,
      preview,
      loading,
      loadError,
      ...exportsState,
      previewJsonRecords,
      jsonTokens: jsonPreview.tokens,
      jsonPreviewTruncated: jsonPreview.truncated,
      jsonPreviewShownChars: jsonPreview.shownChars,
      jsonPreviewTotalChars: jsonPreview.totalChars,
      ...metrics,
      handleViewModeChange,
      handleRestoreManualRow,
      handleRemoveColumnRule,
    }),
    [
      page,
      setPage,
      viewMode,
      onlyErrors,
      exportMode,
      setExportMode,
      pretty,
      setPretty,
      preview,
      loading,
      loadError,
      exportsState,
      previewJsonRecords,
      jsonPreview,
      metrics,
      handleViewModeChange,
      handleRestoreManualRow,
      handleRemoveColumnRule,
    ],
  );
}
