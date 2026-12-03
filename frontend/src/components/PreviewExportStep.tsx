import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  EyeOff,
  FileJson2,
  Filter,
  Loader2,
  RotateCcw,
  Table2,
  X,
} from 'lucide-react';
import { apiClient } from '../api/client';
import type {
  ExportMode,
  FieldMappingRule,
  IgnoredRowInfo,
  PreviewRowMeta,
  SelectedSourceTable,
  TableTransformInput,
  TargetSchema,
  TransformError,
  TransformPreviewResponse,
  WorkspaceStep,
} from '../types/domain';
import { createDefaultIgnoreRules } from '../utils/tableCleanup';

interface PreviewExportStepProps {
  schema: TargetSchema | null;
  selectedTables: SelectedSourceTable[];
  tableMappings: Record<string, FieldMappingRule[]>;
  onSelectedTablesChange?: (next: SelectedSourceTable[]) => void;
  onGoToStep: (step: WorkspaceStep) => void;
}

const DEFAULT_PAGE_SIZE = 25;

function getNestedValue(record: Record<string, unknown>, path: string): unknown {
  const segments = path.split('.');
  let current: unknown = record;
  for (const segment of segments) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function slugifyFilename(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'wrangler-export';
}

interface JsonToken {
  type: 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punct';
  text: string;
}

const JSON_TOKEN_RE =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

function tokenizeJson(jsonText: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let lastIndex = 0;

  for (const match of jsonText.matchAll(JSON_TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ type: 'punct', text: jsonText.slice(lastIndex, idx) });
    }
    const raw = match[0];
    if (raw.startsWith('"')) {
      if (raw.endsWith(':')) {
        tokens.push({ type: 'key', text: raw.slice(0, -1) });
        tokens.push({ type: 'punct', text: ':' });
      } else {
        tokens.push({ type: 'string', text: raw });
      }
    } else if (raw === 'true' || raw === 'false') {
      tokens.push({ type: 'boolean', text: raw });
    } else if (raw === 'null') {
      tokens.push({ type: 'null', text: raw });
    } else {
      tokens.push({ type: 'number', text: raw });
    }
    lastIndex = idx + raw.length;
  }

  if (lastIndex < jsonText.length) {
    tokens.push({ type: 'punct', text: jsonText.slice(lastIndex) });
  }
  return tokens;
}

function tokenColor(type: JsonToken['type']): string {
  switch (type) {
    case 'key':
      return 'var(--ms-primary)';
    case 'string':
      return 'var(--ms-success)';
    case 'number':
      return 'var(--ms-warning)';
    case 'boolean':
      return 'var(--ms-primary)';
    case 'null':
      return 'var(--ms-fg-muted)';
    default:
      return 'var(--ms-fg)';
  }
}

export function PreviewExportStep({
  schema,
  selectedTables,
  tableMappings,
  onSelectedTablesChange,
  onGoToStep,
}: PreviewExportStepProps) {
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<'all' | 'errors' | 'ignored'>('all');
  const onlyErrors = viewMode === 'errors';
  const [exportMode, setExportMode] = useState<ExportMode>('fallback');
  const [pretty, setPretty] = useState(true);

  const [preview, setPreview] = useState<TransformPreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [exportingAction, setExportingAction] = useState<'download' | 'copy' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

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
        if (!active) return;
        setPreview(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load transform preview.');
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
    if (exportMode !== 'skip_invalid') {
      return allRecords;
    }
    return allRecords.filter((_, idx) => preview?.row_meta?.[idx]?.is_valid !== false);
  }, [preview, exportMode]);

  const jsonPreviewText = useMemo(() => {
    return pretty ? JSON.stringify(previewJsonRecords, null, 2) : JSON.stringify(previewJsonRecords);
  }, [previewJsonRecords, pretty]);

  const jsonTokens = useMemo(() => tokenizeJson(jsonPreviewText), [jsonPreviewText]);

  if (!schema) {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <div
          className="max-w-md rounded-md border p-6 text-center"
          style={{
            backgroundColor: 'var(--ms-surface)',
            borderColor: 'var(--ms-border)',
          }}
        >
          <h2 className="text-base font-semibold" style={{ color: 'var(--ms-fg)' }}>
            No Target Schema Selected
          </h2>
          <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ms-fg-muted)' }}>
            Create or select a Target Schema before previewing and exporting Output Records.
          </p>
          <button
            type="button"
            onClick={() => onGoToStep(1)}
            className="mt-4 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--ms-primary)',
              color: 'var(--ms-primary-fg)',
            }}
          >
            Go to Target Schema
          </button>
        </div>
      </main>
    );
  }

  if (selectedTables.length === 0) {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <div
          className="max-w-md rounded-md border p-6 text-center"
          style={{
            backgroundColor: 'var(--ms-surface)',
            borderColor: 'var(--ms-border)',
          }}
        >
          <h2 className="text-base font-semibold" style={{ color: 'var(--ms-fg)' }}>
            No Source Tables Selected
          </h2>
          <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ms-fg-muted)' }}>
            Upload one or more .xlsx Source Files and select at least one Source Table to preview
            and export.
          </p>
          <button
            type="button"
            onClick={() => onGoToStep(2)}
            className="mt-4 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--ms-primary)',
              color: 'var(--ms-primary-fg)',
            }}
          >
            Go to Upload &amp; Tables
          </button>
        </div>
      </main>
    );
  }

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

  const handleViewModeChange = (nextMode: 'all' | 'errors' | 'ignored') => {
    setViewMode(nextMode);
    setPage(1);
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
              if (targetVal === '') return !isRuleEmpty;
              return r.value.trim().toLowerCase() !== targetVal;
            }),
          },
        };
      }),
    );
  };

  const handleDownloadJson = async () => {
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
      window.setTimeout(() => setCopied(false), 2000);
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : 'Failed to copy JSON to clipboard.');
    } finally {
      setExportingAction(null);
    }
  };

  const startIndex = filteredTotal === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(filteredTotal, (page - 1) * pageSize + records.length);

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Summary & Export Controls Bar */}
      <section
        aria-label="Validation summary and export controls"
        className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5"
        style={{
          backgroundColor: 'var(--ms-surface)',
          borderColor: 'var(--ms-border)',
        }}
      >
        {/* Left: Validation Metrics + Row Filter */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold" style={{ color: 'var(--ms-fg)' }}>
              <span className="ms-mono">{totalRows}</span> Output Records
            </span>
            <span style={{ color: 'var(--ms-fg-muted)' }}>
              ({selectedTables.length} Source {selectedTables.length === 1 ? 'Table' : 'Tables'})
            </span>
          </div>

          <span
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ms-mono"
            style={{
              backgroundColor: 'var(--ms-success-soft)',
              color: 'var(--ms-success)',
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {validRows} valid
          </span>

          <span
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ms-mono"
            style={{
              backgroundColor: invalidRows > 0 ? 'var(--ms-danger-soft)' : 'var(--ms-surface-subtle)',
              color: invalidRows > 0 ? 'var(--ms-danger)' : 'var(--ms-fg-muted)',
            }}
          >
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {invalidRows} invalid
          </span>

          <span
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ms-mono"
            style={{
              backgroundColor: ignoredCount > 0 ? 'var(--ms-warning-soft)' : 'var(--ms-surface-subtle)',
              color: ignoredCount > 0 ? 'var(--ms-warning)' : 'var(--ms-fg-muted)',
            }}
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            {ignoredCount} ignored
          </span>

          <div
            role="group"
            aria-label="Filter Output Records"
            className="inline-flex items-center rounded border p-0.5"
            style={{
              borderColor: 'var(--ms-border)',
              backgroundColor: 'var(--ms-surface-subtle)',
            }}
          >
            <button
              type="button"
              aria-pressed={viewMode === 'all'}
              onClick={() => handleViewModeChange('all')}
              className="flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: viewMode === 'all' ? 'var(--ms-surface)' : 'transparent',
                color: viewMode === 'all' ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
              }}
            >
              All rows
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'errors'}
              onClick={() => handleViewModeChange('errors')}
              className="flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: viewMode === 'errors' ? 'var(--ms-surface)' : 'transparent',
                color: viewMode === 'errors' ? 'var(--ms-danger)' : 'var(--ms-fg-muted)',
              }}
            >
              <Filter className="h-3 w-3" aria-hidden="true" />
              Invalid rows only
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'ignored'}
              onClick={() => handleViewModeChange('ignored')}
              className="flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: viewMode === 'ignored' ? 'var(--ms-surface)' : 'transparent',
                color: viewMode === 'ignored' ? 'var(--ms-warning)' : 'var(--ms-fg-muted)',
              }}
            >
              <EyeOff className="h-3 w-3" aria-hidden="true" />
              Ignored rows ({ignoredCount})
            </button>
          </div>
        </div>

        {/* Right: Export Mode + Copy & Download */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Invalid row export mode"
            className="inline-flex items-center rounded border p-0.5"
            style={{
              borderColor: 'var(--ms-border)',
              backgroundColor: 'var(--ms-surface-subtle)',
            }}
          >
            <button
              type="button"
              aria-pressed={exportMode === 'fallback'}
              onClick={() => setExportMode('fallback')}
              className="rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: exportMode === 'fallback' ? 'var(--ms-surface)' : 'transparent',
                color: exportMode === 'fallback' ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
              }}
            >
              Include with null fallback
            </button>
            <button
              type="button"
              aria-pressed={exportMode === 'skip_invalid'}
              onClick={() => setExportMode('skip_invalid')}
              className="rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: exportMode === 'skip_invalid' ? 'var(--ms-surface)' : 'transparent',
                color: exportMode === 'skip_invalid' ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
              }}
            >
              Skip invalid rows
            </button>
          </div>

          <button
            type="button"
            disabled={exportingAction !== null}
            onClick={handleCopyJson}
            className="flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50"
            style={{
              borderColor: copied ? 'var(--ms-success)' : 'var(--ms-border-strong)',
              backgroundColor: copied ? 'var(--ms-success-soft)' : 'var(--ms-surface)',
              color: copied ? 'var(--ms-success)' : 'var(--ms-fg)',
            }}
          >
            {exportingAction === 'copy' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : copied ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied!' : 'Copy to Clipboard'}</span>
          </button>

          <button
            type="button"
            disabled={exportingAction !== null}
            onClick={handleDownloadJson}
            className="flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors duration-150 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--ms-primary)',
              color: 'var(--ms-primary-fg)',
            }}
          >
            {exportingAction === 'download' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Download .json</span>
          </button>
        </div>
      </section>

      {/* Error Banner (if preview or export fails) */}
      {(loadError || exportError) && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b px-4 py-2 text-xs"
          style={{
            backgroundColor: 'var(--ms-danger-soft)',
            borderColor: 'var(--ms-danger)',
            color: 'var(--ms-danger)',
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{loadError ?? exportError}</span>
        </div>
      )}

      {/* Field Error Summary Strip */}
      {fieldErrorEntries.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2 border-b px-4 py-1.5 text-xs"
          style={{
            backgroundColor: 'var(--ms-surface-subtle)',
            borderColor: 'var(--ms-border)',
          }}
        >
          <span className="font-medium" style={{ color: 'var(--ms-fg-muted)' }}>
            Validation issues:
          </span>
          {fieldErrorEntries.map(([path, summary]) => (
            <span
              key={path}
              title={summary.sample_message}
              className="inline-flex items-center gap-1 rounded border px-2 py-0.5 ms-mono text-[11px]"
              style={{
                backgroundColor: 'var(--ms-danger-soft)',
                borderColor: 'var(--ms-danger)',
                color: 'var(--ms-danger)',
              }}
            >
              <span>{path}</span>
              <span>({summary.count})</span>
            </span>
          ))}
        </div>
      )}

      {/* Main Split Workspace: Output Records Table + Live JSON Preview */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Left Pane: Paginated Output Records Table */}
        <section
          aria-label="Output Records table"
          className="flex min-h-0 flex-col border-r lg:col-span-7"
          style={{
            borderColor: 'var(--ms-border)',
            backgroundColor: 'var(--ms-ground)',
          }}
        >
          <div
            className="flex items-center justify-between border-b px-4 py-2"
            style={{
              backgroundColor: 'var(--ms-surface)',
              borderColor: 'var(--ms-border)',
            }}
          >
            <div className="flex items-center gap-2">
              <Table2 className="h-4 w-4" style={{ color: 'var(--ms-primary)' }} aria-hidden="true" />
              <h2 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--ms-fg)' }}>
                Output Records
              </h2>
              <span className="ms-mono text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                {filteredTotal === 0
                  ? '0 records'
                  : `Showing ${startIndex}–${endIndex} of ${filteredTotal}`}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous page"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  borderColor: 'var(--ms-border)',
                  backgroundColor: 'var(--ms-surface)',
                  color: 'var(--ms-fg)',
                }}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Prev</span>
              </button>
              <span className="ms-mono px-1.5 text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                aria-label="Next page"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  borderColor: 'var(--ms-border)',
                  backgroundColor: 'var(--ms-surface)',
                  color: 'var(--ms-fg)',
                }}
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-auto">
            {viewMode === 'ignored' ? (
              ignoredRows.length === 0 ? (
                <div
                  className="flex h-40 items-center justify-center text-xs"
                  style={{ color: 'var(--ms-fg-muted)' }}
                >
                  No rows were ignored across the selected Source Tables.
                </div>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr
                      style={{
                        backgroundColor: 'var(--ms-surface-subtle)',
                        borderBottom: '1px solid var(--ms-border)',
                      }}
                    >
                      <th
                        className="whitespace-nowrap border-r px-3 py-2 font-semibold"
                        style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
                      >
                        Source
                      </th>
                      <th
                        className="whitespace-nowrap border-r px-3 py-2 font-semibold"
                        style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
                      >
                        Reason
                      </th>
                      <th
                        className="whitespace-nowrap border-r px-3 py-2 font-semibold"
                        style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
                      >
                        Raw Values
                      </th>
                      <th
                        className="whitespace-nowrap px-3 py-2 text-right font-semibold"
                        style={{ color: 'var(--ms-fg-muted)' }}
                      >
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ignoredRows.map((item) => {
                      const tableObj = selectedTables.find((t) => t.id === item.table_id);
                      const isExplicitManual =
                        item.reason_type === 'manual' &&
                        Boolean(tableObj?.ignore_rules?.manual_rows.includes(item.row_number));
                      const rawSummary =
                        Object.entries(item.raw_values)
                          .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
                          .map(([k, v]) => `${k}: ${String(v)}`)
                          .join(' · ') || '(blank row)';
                      return (
                        <tr
                          key={`${item.table_id}-${item.row_number}`}
                          className="border-b"
                          style={{
                            borderColor: 'var(--ms-border)',
                            backgroundColor: 'var(--ms-surface)',
                          }}
                        >
                          <td
                            className="ms-mono whitespace-nowrap border-r px-3 py-2"
                            style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
                          >
                            {item.sheet} #{item.row_number}
                          </td>
                          <td
                            className="whitespace-nowrap border-r px-3 py-2"
                            style={{ borderColor: 'var(--ms-border)' }}
                          >
                            <span
                              className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium"
                              style={{
                                backgroundColor:
                                  item.reason_type === 'column_rule'
                                    ? 'var(--ms-warning-soft)'
                                    : item.reason_type === 'horizontal_merge'
                                      ? 'var(--ms-danger-soft)'
                                      : 'var(--ms-surface-subtle)',
                                color:
                                  item.reason_type === 'column_rule'
                                    ? 'var(--ms-warning)'
                                    : item.reason_type === 'horizontal_merge'
                                      ? 'var(--ms-danger)'
                                      : 'var(--ms-fg-muted)',
                              }}
                            >
                              {item.reason_label}
                            </span>
                          </td>
                          <td
                            className="ms-mono max-w-md truncate border-r px-3 py-2"
                            style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg)' }}
                            title={rawSummary}
                          >
                            {rawSummary}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            {isExplicitManual && onSelectedTablesChange && (
                              <button
                                type="button"
                                onClick={() => handleRestoreManualRow(item)}
                                className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer"
                                style={{
                                  borderColor: 'var(--ms-border-strong)',
                                  backgroundColor: 'var(--ms-surface-subtle)',
                                  color: 'var(--ms-fg)',
                                }}
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>Restore row</span>
                              </button>
                            )}
                            {item.reason_type === 'column_rule' && onSelectedTablesChange && (
                              <button
                                type="button"
                                onClick={() => handleRemoveColumnRule(item)}
                                className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer"
                                style={{
                                  borderColor: 'var(--ms-warning)',
                                  backgroundColor: 'var(--ms-warning-soft)',
                                  color: 'var(--ms-warning)',
                                }}
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                                <span>Remove rule</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )
            ) : loading && !preview ? (
              <div
                className="flex h-40 items-center justify-center gap-2 text-xs"
                style={{ color: 'var(--ms-fg-muted)' }}
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Combining Source Tables…</span>
              </div>
            ) : records.length === 0 ? (
              <div
                className="flex h-40 items-center justify-center text-xs"
                style={{ color: 'var(--ms-fg-muted)' }}
              >
                {onlyErrors
                  ? 'No invalid Output Records found.'
                  : 'No Output Records produced from the selected Source Tables.'}
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10">
                  <tr
                    style={{
                      backgroundColor: 'var(--ms-surface-subtle)',
                      borderBottom: '1px solid var(--ms-border)',
                    }}
                  >
                    <th
                      className="whitespace-nowrap border-r px-3 py-2 font-semibold"
                      style={{
                        borderColor: 'var(--ms-border)',
                        color: 'var(--ms-fg-muted)',
                      }}
                    >
                      Source
                    </th>
                    {schema.fields.map((field) => (
                      <th
                        key={field.path}
                        className="whitespace-nowrap border-r px-3 py-2 font-semibold ms-mono"
                        style={{
                          borderColor: 'var(--ms-border)',
                          color: 'var(--ms-fg)',
                        }}
                      >
                        {field.path}
                        {field.required && (
                          <span style={{ color: 'var(--ms-danger)' }} aria-label="required">
                            *
                          </span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {records.map((record, rowIdx) => {
                    const meta = rowMeta[rowIdx];
                    const isValid = meta ? meta.is_valid : true;
                    const errorByPath = new Map<string, TransformError>();
                    if (meta) {
                      for (const err of meta.errors) {
                        errorByPath.set(err.target_path, err);
                      }
                    }

                    return (
                      <tr
                        key={meta ? `${meta.table_id}-${meta.row_number}-${rowIdx}` : rowIdx}
                        style={{
                          backgroundColor: isValid
                            ? 'var(--ms-surface)'
                            : 'var(--ms-danger-soft)',
                          borderBottom: '1px solid var(--ms-border)',
                        }}
                      >
                        <td
                          className="whitespace-nowrap border-r px-3 py-1.5 ms-mono text-[11px]"
                          style={{
                            borderColor: 'var(--ms-border)',
                            borderLeft: isValid
                              ? '3px solid transparent'
                              : '3px solid var(--ms-danger)',
                            color: 'var(--ms-fg-muted)',
                          }}
                        >
                          <div className="flex items-center gap-1.5">
                            {isValid ? (
                              <CheckCircle2
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: 'var(--ms-success)' }}
                                aria-label="Valid row"
                              />
                            ) : (
                              <AlertCircle
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: 'var(--ms-danger)' }}
                                aria-label="Invalid row"
                              />
                            )}
                            {meta ? (
                              <span title={`${meta.source_file} · ${meta.sheet} · Row ${meta.row_number}`}>
                                {meta.sheet} #{meta.row_number}
                              </span>
                            ) : (
                              <span>#{startIndex + rowIdx}</span>
                            )}
                          </div>
                        </td>

                        {schema.fields.map((field) => {
                          const cellValue = getNestedValue(record, field.path);
                          const cellError = errorByPath.get(field.path);
                          const formatted = formatCellValue(cellValue);

                          if (cellError) {
                            return (
                              <td
                                key={field.path}
                                data-testid={`invalid-cell-${rowIdx}-${field.path}`}
                                title={cellError.message}
                                className="max-w-[220px] truncate border-r px-3 py-1.5 ms-mono"
                                style={{
                                  borderColor: 'var(--ms-danger)',
                                  backgroundColor: 'var(--ms-danger-soft)',
                                  color: 'var(--ms-danger)',
                                }}
                              >
                                <span className="inline-flex items-center gap-1 font-medium">
                                  <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span>{formatted}</span>
                                </span>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={field.path}
                              title={formatted}
                              className="max-w-[220px] truncate border-r px-3 py-1.5 ms-mono"
                              style={{
                                borderColor: 'var(--ms-border)',
                                color:
                                  cellValue === null || cellValue === undefined
                                    ? 'var(--ms-fg-muted)'
                                    : 'var(--ms-fg)',
                                fontStyle:
                                  cellValue === null || cellValue === undefined
                                    ? 'italic'
                                    : 'normal',
                              }}
                            >
                              {formatted}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Right Pane: Live Syntax-Highlighted JSON Preview */}
        <section
          aria-label="Live JSON preview"
          className="flex min-h-0 flex-col lg:col-span-5"
          style={{ backgroundColor: 'var(--ms-surface)' }}
        >
          <div
            className="flex items-center justify-between border-b px-4 py-2"
            style={{ borderColor: 'var(--ms-border)' }}
          >
            <div className="flex items-center gap-2">
              <FileJson2
                className="h-4 w-4"
                style={{ color: 'var(--ms-primary)' }}
                aria-hidden="true"
              />
              <h2
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ms-fg)' }}
              >
                JSON Preview
              </h2>
              <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                (Page {page}: {previewJsonRecords.length}{' '}
                {previewJsonRecords.length === 1 ? 'record' : 'records'})
              </span>
            </div>

            <div
              role="group"
              aria-label="JSON formatting"
              className="inline-flex items-center rounded border p-0.5"
              style={{
                borderColor: 'var(--ms-border)',
                backgroundColor: 'var(--ms-surface-subtle)',
              }}
            >
              <button
                type="button"
                aria-pressed={pretty}
                onClick={() => setPretty(true)}
                className="rounded px-2 py-0.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
                style={{
                  backgroundColor: pretty ? 'var(--ms-surface)' : 'transparent',
                  color: pretty ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
                }}
              >
                Pretty
              </button>
              <button
                type="button"
                aria-pressed={!pretty}
                onClick={() => setPretty(false)}
                className="rounded px-2 py-0.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
                style={{
                  backgroundColor: !pretty ? 'var(--ms-surface)' : 'transparent',
                  color: !pretty ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
                }}
              >
                Minified
              </button>
            </div>
          </div>

          <div
            className="min-h-0 flex-1 overflow-auto p-4"
            style={{ backgroundColor: 'var(--ms-ground)' }}
          >
            <pre
              data-testid="json-preview-code"
              className={`ms-mono m-0 text-xs leading-relaxed ${pretty ? 'whitespace-pre' : 'whitespace-pre-wrap break-all'}`}
            >
              {jsonTokens.map((tok, i) => (
                <span key={i} style={{ color: tokenColor(tok.type) }}>
                  {tok.text}
                </span>
              ))}
            </pre>
          </div>

          <div
            className="flex items-center justify-between border-t px-4 py-1.5 text-[11px]"
            style={{
              borderColor: 'var(--ms-border)',
              backgroundColor: 'var(--ms-surface)',
              color: 'var(--ms-fg-muted)',
            }}
          >
            <span>
              Export mode:{' '}
              <strong style={{ color: 'var(--ms-fg)' }}>
                {exportMode === 'skip_invalid'
                  ? `Skip invalid rows (${invalidRows} omitted)`
                  : 'Include with null fallback'}
              </strong>
            </span>
            <span className="ms-mono">{pretty ? 'indent: 2' : 'compact'}</span>
          </div>
        </section>
      </div>
    </main>
  );
}
