import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { apiClient } from '../api/client';
import type {
  ExportAction,
  ExportMode,
  FieldMappingRule,
  IgnoredRowInfo,
  PreviewRowMeta,
  PreviewViewMode,
  SelectedSourceTable,
  SendToCompareTarget,
  Step4PreviewSettings,
  TableTransformInput,
  TargetSchema,
  TransformPreviewResponse,
} from '../types/domain';
import { slugifyFilename, tokenizeJson } from '../utils/jsonPreview';
import { createDefaultIgnoreRules } from '../utils/tableCleanup';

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
  const [exportingAction, setExportingAction] = useState<ExportAction | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const applySettingsUpdate = (
    updater: (prev: Step4PreviewSettings) => Step4PreviewSettings,
  ) => {
    if (onSettingsChange) {
      onSettingsChange(updater);
    } else {
      setLocalSettings(updater);
    }
  };

  const setPage = (next: number | ((prev: number) => number)) => {
    applySettingsUpdate((prev) => ({
      ...prev,
      page: typeof next === 'function' ? next(prev.page) : next,
    }));
  };

  const setExportMode = (nextMode: ExportMode) => {
    applySettingsUpdate((prev) => ({ ...prev, exportMode: nextMode }));
  };

  const setPretty = (nextPretty: boolean) => {
    applySettingsUpdate((prev) => ({ ...prev, pretty: nextPretty }));
  };

  const tableInputs: TableTransformInput[] = useMemo(
    () =>
      selectedTables.map((t) => ({
        upload_id: t.upload_id,
        source_file: t.filename,
        sheet: t.sheet,
        header_row: t.header_row,
        mappings: tableMappings[t.id] ?? [],
        merge_rules: t.merge_rules,
        ignore_rules: t.ignore_rules,
      })),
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
          setLoadError(err instanceof Error ? err.message : 'Failed to load transform preview.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [schema, tableInputs, page, onlyErrors]);

  const previewJsonRecords = useMemo(() => {
    const allRecords = preview?.records ?? [];
    if (exportMode !== 'skip_invalid') return allRecords;
    return allRecords.filter((_, idx) => preview?.row_meta?.[idx]?.is_valid !== false);
  }, [preview, exportMode]);

  const jsonPreviewText = useMemo(
    () => (pretty ? JSON.stringify(previewJsonRecords, null, 2) : JSON.stringify(previewJsonRecords)),
    [previewJsonRecords, pretty],
  );
  const jsonTokens = useMemo(() => tokenizeJson(jsonPreviewText), [jsonPreviewText]);

  const totalRows = preview?.total_rows ?? 0;
  const validRows = preview?.valid_rows ?? 0;
  const invalidRows = preview?.invalid_rows ?? 0;
  const ignoredCount = preview?.ignored_count ?? 0;
  const ignoredRows: IgnoredRowInfo[] = preview?.ignored_rows ?? [];
  const filteredTotal = preview?.filtered_total ?? (onlyErrors ? invalidRows : totalRows);
  const pageSize = preview?.page_size ?? DEFAULT_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(filteredTotal / pageSize));
  const records = preview?.records ?? [];
  const rowMeta: PreviewRowMeta[] = preview?.row_meta ?? [];
  const fieldErrorEntries = Object.entries(preview?.field_error_summary ?? {});
  const startIndex = filteredTotal === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(filteredTotal, (page - 1) * pageSize + records.length);

  const handleViewModeChange = (nextMode: PreviewViewMode) => {
    applySettingsUpdate((prev) => ({ ...prev, viewMode: nextMode, page: 1 }));
  };

  const handleRestoreManualRow = (item: IgnoredRowInfo) => {
    if (!onSelectedTablesChange) return;
    onSelectedTablesChange(
      selectedTables.map((t) => {
        if (t.id !== item.table_id) return t;
        const rules = t.ignore_rules ?? createDefaultIgnoreRules();
        return {
          ...t,
          ignore_rules: {
            ...rules,
            manual_rows: rules.manual_rows.filter((r) => r !== item.row_number),
          },
        };
      }),
    );
  };

  const handleRemoveColumnRule = (item: IgnoredRowInfo) => {
    if (!onSelectedTablesChange || !item.rule_column) return;
    const targetVal = (item.rule_value ?? '').trim().toLowerCase();
    onSelectedTablesChange(
      selectedTables.map((t) => {
        if (t.id !== item.table_id) return t;
        const rules = t.ignore_rules ?? createDefaultIgnoreRules();
        return {
          ...t,
          ignore_rules: {
            ...rules,
            column_rules: rules.column_rules.filter((r) => {
              if (r.column !== item.rule_column) return true;
              const isRuleEmpty = r.match_empty || r.value.trim() === '';
              return targetVal === '' ? !isRuleEmpty : r.value.trim().toLowerCase() !== targetVal;
            }),
          },
        };
      }),
    );
  };

  const handleDownloadJson = async () => {
    if (!schema) return;
    setExportingAction('download');
    setExportError(null);
    try {
      const result = await apiClient.exportTransform({
        schema_id: schema.id,
        fields: schema.fields,
        tables: tableInputs,
        mode: exportMode,
        pretty,
      });
      const blob = new Blob([result.jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${slugifyFilename(schema.name)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : 'Failed to export JSON.');
    } finally {
      setExportingAction(null);
    }
  };

  const handleCopyJson = async () => {
    if (!schema) return;
    setExportingAction('copy');
    setExportError(null);
    try {
      const result = await apiClient.exportTransform({
        schema_id: schema.id,
        fields: schema.fields,
        tables: tableInputs,
        mode: exportMode,
        pretty,
      });
      await navigator.clipboard.writeText(result.jsonText);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : 'Failed to copy JSON to clipboard.');
    } finally {
      setExportingAction(null);
    }
  };

  const handleSendToCompare = async (target: SendToCompareTarget) => {
    if (!schema || !onSendToJsonCompare || totalRows === 0) return;
    setExportingAction('compare');
    setExportError(null);
    try {
      const result = await apiClient.exportTransform({
        schema_id: schema.id,
        fields: schema.fields,
        tables: tableInputs,
        mode: exportMode,
        pretty: true,
      });
      onSendToJsonCompare(result.jsonText, target, `${slugifyFilename(schema.name)}.json`);
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : 'Failed to send JSON to JSON Compare.');
    } finally {
      setExportingAction(null);
    }
  };

  return {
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
    exportingAction,
    exportError,
    copied,
    previewJsonRecords,
    jsonTokens,
    totalRows,
    validRows,
    invalidRows,
    ignoredCount,
    ignoredRows,
    filteredTotal,
    totalPages,
    records,
    rowMeta,
    fieldErrorEntries,
    startIndex,
    endIndex,
    handleViewModeChange,
    handleRestoreManualRow,
    handleRemoveColumnRule,
    handleDownloadJson,
    handleCopyJson,
    handleSendToCompare,
  };
}
