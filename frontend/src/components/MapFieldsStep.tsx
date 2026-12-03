import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Braces,
  CheckCircle2,
  Columns3,
  FileSpreadsheet,
  Plus,
  Table2,
  X,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { JsonTreeMapper } from './JsonTreeMapper';
import { ProfileMatchBar } from './ProfileMatchBar';
import type {
  CasingMode,
  FieldMappingRule,
  FieldType,
  MappingProfile,
  ProfileMatchResult,
  SelectedSourceTable,
  TargetField,
  TargetSchema,
  TransformPreviewResponse,
} from '../types/domain';

interface MapFieldsStepProps {
  schema: TargetSchema | null;
  selectedTables: SelectedSourceTable[];
  tableMappings: Record<string, FieldMappingRule[]>;
  onTableMappingsChange: (next: Record<string, FieldMappingRule[]>) => void;
  onGoToStep: (step: 1 | 2) => void;
}

function createDefaultRule(targetPath: string): FieldMappingRule {
  return {
    target_path: targetPath,
    source_columns: [],
    separator: ' ',
    constant_value: null,
    use_constant: false,
    trim: true,
    casing: 'none',
    date_format: null,
    default_value: null,
  };
}

function getNestedValue(record: Record<string, unknown> | undefined, path: string): unknown {
  if (!record) return undefined;
  const segments = path.split('.');
  let cursor: unknown = record;
  for (const seg of segments) {
    if (cursor === null || cursor === undefined || typeof cursor !== 'object') {
      return undefined;
    }
    cursor = (cursor as Record<string, unknown>)[seg];
  }
  return cursor;
}

function formatSampleValue(value: unknown): { text: string; isNull: boolean } {
  if (value === null || value === undefined) {
    return { text: 'null', isNull: true };
  }
  if (typeof value === 'boolean') {
    return { text: value ? 'true' : 'false', isNull: false };
  }
  if (typeof value === 'object') {
    return { text: JSON.stringify(value), isNull: false };
  }
  return { text: String(value), isNull: false };
}

function typeBadgeStyles(type: FieldType): { bg: string; fg: string } {
  switch (type) {
    case 'number':
      return { bg: 'var(--ms-primary-soft)', fg: 'var(--ms-primary)' };
    case 'boolean':
      return { bg: 'var(--ms-warning-soft)', fg: 'var(--ms-warning)' };
    case 'date':
      return { bg: 'var(--ms-success-soft)', fg: 'var(--ms-success)' };
    default:
      return { bg: 'var(--ms-surface-subtle)', fg: 'var(--ms-fg-muted)' };
  }
}

export function MapFieldsStep({
  schema,
  selectedTables,
  tableMappings,
  onTableMappingsChange,
  onGoToStep,
}: MapFieldsStepProps) {
  const [activeTableId, setActiveTableId] = useState<string | null>(
    selectedTables[0]?.id ?? null,
  );
  const [viewMode, setViewMode] = useState<'table' | 'json-tree'>('table');
  const [preview, setPreview] = useState<TransformPreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [profileMatches, setProfileMatches] = useState<ProfileMatchResult[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [appliedProfilesByTable, setAppliedProfilesByTable] = useState<
    Record<string, MappingProfile | null>
  >({});
  const [matchRefreshKey, setMatchRefreshKey] = useState(0);

  // Keep activeTableId valid when selectedTables changes
  useEffect(() => {
    if (selectedTables.length === 0) {
      setActiveTableId(null);
      return;
    }
    if (!activeTableId || !selectedTables.some((t) => t.id === activeTableId)) {
      setActiveTableId(selectedTables[0].id);
    }
  }, [selectedTables, activeTableId]);

  const activeTable = useMemo(
    () => selectedTables.find((t) => t.id === activeTableId) ?? selectedTables[0] ?? null,
    [selectedTables, activeTableId],
  );

  const activeRulesByPath = useMemo(() => {
    const map = new Map<string, FieldMappingRule>();
    if (!activeTable) return map;
    const list = tableMappings[activeTable.id] ?? [];
    for (const rule of list) {
      map.set(rule.target_path, rule);
    }
    return map;
  }, [activeTable, tableMappings]);

  const getRuleForField = (field: TargetField): FieldMappingRule => {
    return activeRulesByPath.get(field.path) ?? createDefaultRule(field.path);
  };

  const updateRule = (targetPath: string, updater: (prev: FieldMappingRule) => FieldMappingRule) => {
    if (!activeTable) return;
    const currentList = tableMappings[activeTable.id] ?? [];
    const existing = currentList.find((r) => r.target_path === targetPath) ?? createDefaultRule(targetPath);
    const updated = updater(existing);
    const nextList = currentList.some((r) => r.target_path === targetPath)
      ? currentList.map((r) => (r.target_path === targetPath ? updated : r))
      : [...currentList, updated];

    onTableMappingsChange({
      ...tableMappings,
      [activeTable.id]: nextList,
    });
  };

  // Track which source columns are currently mapped in the active table
  const mappedColumnsSet = useMemo(() => {
    const set = new Set<string>();
    for (const rule of activeRulesByPath.values()) {
      if (!rule.use_constant) {
        for (const col of rule.source_columns) {
          if (col) set.add(col);
        }
      }
    }
    return set;
  }, [activeRulesByPath]);

  // Auto-match saved Mapping Profiles whenever active Target Schema or Source Table changes
  useEffect(() => {
    if (!schema || !activeTable || activeTable.headers.length === 0) {
      setProfileMatches([]);
      setSelectedMatchId(null);
      return;
    }

    let active = true;
    apiClient
      .matchProfiles(schema.id, activeTable.headers)
      .then((results) => {
        if (!active) return;
        setProfileMatches(results);
        setSelectedMatchId((prev) =>
          prev && results.some((r) => r.profile.id === prev)
            ? prev
            : results[0]?.profile.id ?? null,
        );
      })
      .catch(() => {
        if (!active) return;
        setProfileMatches([]);
        setSelectedMatchId(null);
      });

    return () => {
      active = false;
    };
  }, [schema?.id, activeTable?.id, activeTable?.headers, matchRefreshKey]);

  const appliedProfile = activeTable ? appliedProfilesByTable[activeTable.id] ?? null : null;

  // Compute new_columns & missing_columns drift for the active table
  const { newColumnsSet, missingColumnsList } = useMemo(() => {
    if (!activeTable) {
      return { newColumnsSet: new Set<string>(), missingColumnsList: [] as string[] };
    }
    const actualSet = new Set(activeTable.headers);
    if (appliedProfile) {
      const expectedSet = new Set(appliedProfile.source_headers);
      const newCols = activeTable.headers.filter((h) => !expectedSet.has(h));
      const missingCols = appliedProfile.source_headers.filter((h) => !actualSet.has(h));
      return { newColumnsSet: new Set(newCols), missingColumnsList: missingCols };
    }
    const selectedMatch =
      profileMatches.find((m) => m.profile.id === selectedMatchId) ?? profileMatches[0] ?? null;
    if (selectedMatch) {
      return {
        newColumnsSet: new Set(selectedMatch.new_columns),
        missingColumnsList: selectedMatch.missing_columns,
      };
    }
    return { newColumnsSet: new Set<string>(), missingColumnsList: [] as string[] };
  }, [activeTable, appliedProfile, profileMatches, selectedMatchId]);

  const applyProfileToActiveTable = (profile: MappingProfile) => {
    if (!activeTable || !schema) return;
    const rulesByPath = new Map(profile.mappings.map((m) => [m.target_path, m]));
    const nextRules = schema.fields.map((field) => {
      const matchedRule = rulesByPath.get(field.path);
      return matchedRule ? { ...matchedRule, source_columns: [...matchedRule.source_columns] } : createDefaultRule(field.path);
    });
    onTableMappingsChange({
      ...tableMappings,
      [activeTable.id]: nextRules,
    });
    setAppliedProfilesByTable((prev) => ({
      ...prev,
      [activeTable.id]: profile,
    }));
  };

  // Fetch live Row 1 transformed sample preview & field error summary for active table
  useEffect(() => {
    if (!schema || !activeTable) {
      setPreview(null);
      return;
    }

    let active = true;
    setLoadingPreview(true);
    setPreviewError(null);

    const rulesList = schema.fields.map((field) => {
      const rule = activeRulesByPath.get(field.path) ?? createDefaultRule(field.path);
      return {
        ...rule,
        source_columns: rule.source_columns.filter((c) => c !== ''),
      };
    });

    apiClient
      .previewTransform({
        schema_id: schema.id,
        fields: schema.fields,
        tables: [
          {
            upload_id: activeTable.upload_id,
            sheet: activeTable.sheet,
            header_row: activeTable.header_row,
            mappings: rulesList,
            merge_rules: activeTable.merge_rules,
            ignore_rules: activeTable.ignore_rules,
          },
        ],
        page: 1,
        page_size: 1,
      })
      .then((res) => {
        if (!active) return;
        setPreview(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPreviewError(err instanceof Error ? err.message : 'Failed to compute live preview.');
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });

    return () => {
      active = false;
    };
  }, [schema, activeTable, activeRulesByPath]);

  if (!schema) {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <div
          className="max-w-md rounded-md border p-6 text-center"
          style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
        >
          <h2 className="text-base font-semibold" style={{ color: 'var(--ms-fg)' }}>
            No Target Schema Selected
          </h2>
          <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ms-fg-muted)' }}>
            Create or select a Target Schema in Step 1 before mapping Source Table columns.
          </p>
          <button
            type="button"
            onClick={() => onGoToStep(1)}
            className="mt-4 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--ms-primary)', color: 'var(--ms-primary-fg)' }}
          >
            Go to Step 1: Target Schema
          </button>
        </div>
      </main>
    );
  }

  if (selectedTables.length === 0 || !activeTable) {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <div
          className="max-w-md rounded-md border p-6 text-center"
          style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
        >
          <h2 className="text-base font-semibold" style={{ color: 'var(--ms-fg)' }}>
            No Source Tables Selected
          </h2>
          <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ms-fg-muted)' }}>
            Upload an .xlsx Source File and select at least one Source Table in Step 2 to start mapping fields.
          </p>
          <button
            type="button"
            onClick={() => onGoToStep(2)}
            className="mt-4 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--ms-primary)', color: 'var(--ms-primary-fg)' }}
          >
            Go to Step 2: Upload &amp; Tables
          </button>
        </div>
      </main>
    );
  }

  const mappedFieldCount = schema.fields.filter((f) => {
    const r = getRuleForField(f);
    if (r.use_constant) return r.constant_value !== null && String(r.constant_value) !== '';
    return r.source_columns.some((c) => c !== '');
  }).length;

  const sampleRecord = preview?.records[0];

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">
      {/* Left Rail: Selected Source Tables & Active Table Source Columns */}
      <aside
        className="flex w-72 shrink-0 flex-col border-r overflow-y-auto"
        style={{
          backgroundColor: 'var(--ms-surface)',
          borderColor: 'var(--ms-border)',
        }}
      >
        {/* Source Tables list */}
        <div className="border-b p-3" style={{ borderColor: 'var(--ms-border)' }}>
          <div className="flex items-center justify-between mb-2">
            <h2
              className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: 'var(--ms-fg-muted)' }}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Source Tables ({selectedTables.length})</span>
            </h2>
          </div>

          <div className="space-y-1">
            {selectedTables.map((table) => {
              const isActive = table.id === activeTable.id;
              const tableRules = tableMappings[table.id] ?? [];
              const tableMappedCount = tableRules.filter(
                (r) =>
                  (r.use_constant && r.constant_value !== null && String(r.constant_value) !== '') ||
                  (!r.use_constant && r.source_columns.some((c) => c !== '')),
              ).length;

              return (
                <button
                  key={table.id}
                  type="button"
                  onClick={() => setActiveTableId(table.id)}
                  aria-current={isActive ? 'true' : undefined}
                  className="w-full rounded border px-2.5 py-2 text-left transition-colors duration-150 cursor-pointer"
                  style={{
                    backgroundColor: isActive ? 'var(--ms-primary-soft)' : 'transparent',
                    borderColor: isActive ? 'var(--ms-primary)' : 'var(--ms-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="truncate text-xs font-semibold"
                      style={{ color: isActive ? 'var(--ms-primary)' : 'var(--ms-fg)' }}
                    >
                      {table.sheet}
                    </span>
                    <span
                      className="ms-mono shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: 'var(--ms-surface-subtle)',
                        color: 'var(--ms-fg-muted)',
                      }}
                    >
                      {table.total_rows} rows
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span
                      className="flex items-center gap-1 truncate text-[11px]"
                      style={{ color: 'var(--ms-fg-muted)' }}
                    >
                      <FileSpreadsheet className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{table.filename}</span>
                    </span>
                    <span
                      className="ms-mono shrink-0 text-[10px]"
                      style={{ color: 'var(--ms-fg-muted)' }}
                    >
                      {tableMappedCount}/{schema.fields.length}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Source Table's Source Columns */}
        <section
          aria-label="Source Columns"
          className="flex-1 p-3 overflow-y-auto"
        >
          <div className="flex items-center justify-between mb-2">
            <h2
              className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: 'var(--ms-fg-muted)' }}
            >
              <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Source Columns ({activeTable.headers.length})</span>
            </h2>
          </div>

          {activeTable.headers.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
              No headers extracted for this Source Table.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {activeTable.headers.map((header) => {
                const isMapped = mappedColumnsSet.has(header);
                const isNew = newColumnsSet.has(header);
                return (
                  <span
                    key={header}
                    className="ms-mono inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px]"
                    style={{
                      backgroundColor: isMapped
                        ? 'var(--ms-primary-soft)'
                        : isNew
                          ? 'var(--ms-warning-soft)'
                          : 'var(--ms-surface-subtle)',
                      borderColor: isMapped
                        ? 'var(--ms-primary)'
                        : isNew
                          ? 'var(--ms-warning)'
                          : 'var(--ms-border)',
                      color: isMapped ? 'var(--ms-primary)' : 'var(--ms-fg)',
                    }}
                  >
                    <span>{header}</span>
                    {isNew && (
                      <span
                        data-testid={`new-col-badge-${header}`}
                        className="rounded px-1 py-0 text-[9px] font-bold uppercase tracking-wide"
                        style={{
                          backgroundColor: 'var(--ms-warning)',
                          color: 'var(--ms-on-status)',
                        }}
                      >
                        New
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          )}

          {missingColumnsList.length > 0 && (
            <div className="mt-3 pt-2.5 border-t" style={{ borderColor: 'var(--ms-border)' }}>
              <h3
                className="text-[10px] font-semibold uppercase tracking-wider mb-1.5 flex items-center gap-1"
                style={{ color: 'var(--ms-danger)' }}
              >
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                <span>Missing Expected ({missingColumnsList.length})</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {missingColumnsList.map((col) => (
                  <span
                    key={col}
                    className="ms-mono inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px]"
                    style={{
                      backgroundColor: 'var(--ms-danger-soft)',
                      borderColor: 'var(--ms-danger)',
                      color: 'var(--ms-danger)',
                    }}
                  >
                    {col}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </aside>

      {/* Main Workspace: Inline Transform Pipeline */}
      <main className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top Context Bar */}
        <div
          className="flex items-center justify-between gap-4 border-b px-4 py-2.5 shrink-0"
          style={{
            backgroundColor: 'var(--ms-surface)',
            borderColor: 'var(--ms-border)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <h1 className="text-sm font-semibold truncate" style={{ color: 'var(--ms-fg)' }}>
                Field Mappings — <span className="ms-mono">{activeTable.sheet}</span>
              </h1>
              <p className="text-[11px] truncate" style={{ color: 'var(--ms-fg-muted)' }}>
                {activeTable.filename} · Header row {activeTable.header_row} · Target Schema:{' '}
                <strong style={{ color: 'var(--ms-fg)' }}>{schema.name}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Segmented View Toggle: Table Pipeline | JSON-Tree */}
            <div
              role="group"
              aria-label="Mapping view mode"
              className="inline-flex rounded border p-0.5"
              style={{
                backgroundColor: 'var(--ms-surface-subtle)',
                borderColor: 'var(--ms-border)',
              }}
            >
              <button
                type="button"
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 cursor-pointer"
                style={{
                  backgroundColor: viewMode === 'table' ? 'var(--ms-primary)' : 'transparent',
                  color: viewMode === 'table' ? 'var(--ms-primary-fg)' : 'var(--ms-fg-muted)',
                }}
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Table Pipeline</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'json-tree'}
                onClick={() => setViewMode('json-tree')}
                className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 cursor-pointer"
                style={{
                  backgroundColor:
                    viewMode === 'json-tree' ? 'var(--ms-primary)' : 'transparent',
                  color:
                    viewMode === 'json-tree' ? 'var(--ms-primary-fg)' : 'var(--ms-fg-muted)',
                }}
              >
                <Braces className="h-3.5 w-3.5" aria-hidden="true" />
                <span>JSON-Tree</span>
              </button>
            </div>

            <span
              className="ms-mono rounded border px-2 py-1 text-[11px]"
              style={{
                backgroundColor: 'var(--ms-surface-subtle)',
                borderColor: 'var(--ms-border)',
                color: 'var(--ms-fg)',
              }}
            >
              {mappedFieldCount}/{schema.fields.length} mapped
            </span>

            {preview && (
              <span
                className="ms-mono inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor:
                    preview.invalid_rows > 0
                      ? 'var(--ms-danger-soft)'
                      : 'var(--ms-success-soft)',
                  borderColor:
                    preview.invalid_rows > 0 ? 'var(--ms-danger)' : 'var(--ms-success)',
                  color: preview.invalid_rows > 0 ? 'var(--ms-danger)' : 'var(--ms-success)',
                }}
              >
                {preview.invalid_rows > 0 ? (
                  <>
                    <AlertCircle className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {preview.valid_rows}/{preview.total_rows} valid · {preview.invalid_rows}{' '}
                      invalid
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {preview.valid_rows}/{preview.total_rows} valid
                    </span>
                  </>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Mapping Profile Auto-Match Banner & Save/Import/Export Controls */}
        <ProfileMatchBar
          schema={schema}
          activeTable={activeTable}
          currentRules={schema.fields.map((field) => getRuleForField(field))}
          matches={profileMatches}
          selectedMatchId={selectedMatchId}
          appliedProfile={appliedProfile}
          onSelectMatchId={setSelectedMatchId}
          onApplyMatch={(match) => applyProfileToActiveTable(match.profile)}
          onProfileSaved={(profile) => {
            setAppliedProfilesByTable((prev) => ({
              ...prev,
              [activeTable.id]: profile,
            }));
            setMatchRefreshKey((k) => k + 1);
          }}
          onProfileImported={(profile) => {
            applyProfileToActiveTable(profile);
            setMatchRefreshKey((k) => k + 1);
          }}
          onProfileDeleted={(deletedId) => {
            setAppliedProfilesByTable((prev) => {
              const next = { ...prev };
              for (const key of Object.keys(next)) {
                if (next[key]?.id === deletedId) next[key] = null;
              }
              return next;
            });
            setMatchRefreshKey((k) => k + 1);
          }}
        />

        {previewError && (
          <div
            role="alert"
            className="mx-4 mt-3 flex items-center gap-2 rounded border px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--ms-danger-soft)',
              borderColor: 'var(--ms-danger)',
              color: 'var(--ms-danger)',
            }}
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{previewError}</span>
          </div>
        )}

        {/* Active Mapping View: Table Pipeline or Interactive JSON-Tree */}
        <div className="flex-1 overflow-auto p-4">
          {viewMode === 'json-tree' ? (
            <JsonTreeMapper
              fields={schema.fields}
              sourceHeaders={activeTable.headers}
              getRuleForField={getRuleForField}
              onUpdateRule={updateRule}
              sampleRecord={sampleRecord}
              fieldErrorSummary={preview?.field_error_summary ?? {}}
              loadingPreview={loadingPreview}
              hasPreview={preview !== null}
            />
          ) : (
            <div
              className="rounded-md border overflow-hidden"
              style={{
                backgroundColor: 'var(--ms-surface)',
                borderColor: 'var(--ms-border)',
              }}
            >
            <table className="w-full border-collapse text-left">
              <thead>
                <tr
                  className="border-b text-[11px] font-semibold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'var(--ms-surface-subtle)',
                    borderColor: 'var(--ms-border)',
                    color: 'var(--ms-fg-muted)',
                  }}
                >
                  <th className="px-3 py-2 w-56">Target Schema Field</th>
                  <th className="px-3 py-2">Inline Transform Pipeline</th>
                  <th className="px-3 py-2 w-64">Live Sample Preview (Row 1)</th>
                </tr>
              </thead>
              <tbody>
                {schema.fields.map((field) => {
                  const rule = getRuleForField(field);
                  const badge = typeBadgeStyles(field.type);
                  const colSlots =
                    rule.source_columns.length > 0 ? rule.source_columns : [''];
                  const rawSample = getNestedValue(sampleRecord, field.path);
                  const formattedSample = formatSampleValue(rawSample);
                  const fieldError = preview?.field_error_summary[field.path];

                  return (
                    <tr
                      key={field.path}
                      data-testid={`mapping-row-${field.path}`}
                      className="border-b last:border-b-0 align-middle transition-colors duration-150"
                      style={{ borderColor: 'var(--ms-border)' }}
                    >
                      {/* Col 1: Target Field */}
                      <td className="px-3 py-2.5 align-top">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="ms-mono text-xs font-semibold"
                            style={{ color: 'var(--ms-fg)' }}
                          >
                            {field.path}
                          </span>
                          {field.required && (
                            <span
                              className="rounded px-1 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--ms-danger-soft)',
                                color: 'var(--ms-danger)',
                              }}
                              title="Required field"
                            >
                              REQ
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span
                            className="ms-mono rounded px-1.5 py-0.5 text-[10px] font-medium"
                            style={{ backgroundColor: badge.bg, color: badge.fg }}
                          >
                            {field.type}
                          </span>
                          {field.default !== null && field.default !== '' && (
                            <span
                              className="ms-mono text-[10px]"
                              style={{ color: 'var(--ms-fg-muted)' }}
                            >
                              schema def: {String(field.default)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Col 2: Inline Transform Pipeline */}
                      <td className="px-3 py-2.5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {/* Mode Toggle: Columns vs Constant */}
                          <button
                            type="button"
                            aria-label={`Use constant for ${field.path}`}
                            aria-pressed={rule.use_constant}
                            onClick={() =>
                              updateRule(field.path, (prev) => ({
                                ...prev,
                                use_constant: !prev.use_constant,
                              }))
                            }
                            className="rounded border px-2 py-1 text-[11px] font-medium transition-colors duration-150 cursor-pointer"
                            style={{
                              backgroundColor: rule.use_constant
                                ? 'var(--ms-primary-soft)'
                                : 'var(--ms-surface-subtle)',
                              borderColor: rule.use_constant
                                ? 'var(--ms-primary)'
                                : 'var(--ms-border)',
                              color: rule.use_constant
                                ? 'var(--ms-primary)'
                                : 'var(--ms-fg-muted)',
                            }}
                          >
                            {rule.use_constant ? 'Constant' : 'Columns'}
                          </button>

                          {rule.use_constant ? (
                            <input
                              type="text"
                              aria-label={`Constant value for ${field.path}`}
                              value={rule.constant_value === null ? '' : String(rule.constant_value)}
                              onChange={(e) =>
                                updateRule(field.path, (prev) => ({
                                  ...prev,
                                  constant_value: e.target.value,
                                }))
                              }
                              placeholder="Constant value..."
                              className="ms-mono h-7 w-44 rounded border px-2 text-xs"
                              style={{
                                backgroundColor: 'var(--ms-ground)',
                                borderColor: 'var(--ms-border-strong)',
                                color: 'var(--ms-fg)',
                              }}
                            />
                          ) : (
                            <>
                              {colSlots.map((selectedCol, idx) => {
                                const isMissingCol =
                                  selectedCol !== '' && !activeTable.headers.includes(selectedCol);
                                return (
                                <div key={idx} className="inline-flex items-center gap-1">
                                  {idx > 0 && (
                                    <span
                                      className="text-[11px] font-semibold"
                                      style={{ color: 'var(--ms-fg-muted)' }}
                                    >
                                      +
                                    </span>
                                  )}
                                  <select
                                    aria-label={`Source column ${idx + 1} for ${field.path}`}
                                    value={selectedCol}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateRule(field.path, (prev) => {
                                        const nextCols =
                                          prev.source_columns.length > 0
                                            ? [...prev.source_columns]
                                            : [''];
                                        nextCols[idx] = val;
                                        if (nextCols.length === 1 && nextCols[0] === '') {
                                          return { ...prev, source_columns: [] };
                                        }
                                        return { ...prev, source_columns: nextCols };
                                      });
                                    }}
                                    className="ms-mono h-7 rounded border px-2 text-xs"
                                    style={{
                                      backgroundColor: isMissingCol
                                        ? 'var(--ms-danger-soft)'
                                        : 'var(--ms-ground)',
                                      borderColor: isMissingCol
                                        ? 'var(--ms-danger)'
                                        : 'var(--ms-border-strong)',
                                      color: isMissingCol ? 'var(--ms-danger)' : 'var(--ms-fg)',
                                    }}
                                  >
                                    <option value="">— Unmapped —</option>
                                    {isMissingCol && (
                                      <option value={selectedCol}>
                                        {selectedCol} (missing)
                                      </option>
                                    )}
                                    {activeTable.headers.map((h) => (
                                      <option key={h} value={h}>
                                        {h}
                                      </option>
                                    ))}
                                  </select>

                                  {idx > 0 && (
                                    <button
                                      type="button"
                                      aria-label={`Remove column ${idx + 1} for ${field.path}`}
                                      onClick={() =>
                                        updateRule(field.path, (prev) => ({
                                          ...prev,
                                          source_columns: prev.source_columns.filter(
                                            (_, i) => i !== idx,
                                          ),
                                        }))
                                      }
                                      className="flex h-6 w-6 items-center justify-center rounded border cursor-pointer"
                                      style={{
                                        borderColor: 'var(--ms-border)',
                                        color: 'var(--ms-fg-muted)',
                                      }}
                                    >
                                      <X className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                                );
                              })}

                              <button
                                type="button"
                                aria-label={`Add source column for ${field.path}`}
                                onClick={() =>
                                  updateRule(field.path, (prev) => {
                                    const base =
                                      prev.source_columns.length > 0
                                        ? prev.source_columns
                                        : [''];
                                    return {
                                      ...prev,
                                      source_columns: [...base, ''],
                                    };
                                  })
                                }
                                className="inline-flex h-7 items-center gap-0.5 rounded border px-1.5 text-[11px] font-medium cursor-pointer"
                                style={{
                                  borderColor: 'var(--ms-border)',
                                  color: 'var(--ms-fg-muted)',
                                }}
                                title="Concatenate another Source Column"
                              >
                                <Plus className="h-3 w-3" aria-hidden="true" />
                                <span>Col</span>
                              </button>

                              {colSlots.length > 1 && (
                                <label className="inline-flex items-center gap-1 text-[11px]">
                                  <span style={{ color: 'var(--ms-fg-muted)' }}>Sep</span>
                                  <input
                                    type="text"
                                    aria-label={`Separator for ${field.path}`}
                                    value={rule.separator}
                                    onChange={(e) =>
                                      updateRule(field.path, (prev) => ({
                                        ...prev,
                                        separator: e.target.value,
                                      }))
                                    }
                                    className="ms-mono h-7 w-14 rounded border px-1.5 text-xs"
                                    style={{
                                      backgroundColor: 'var(--ms-ground)',
                                      borderColor: 'var(--ms-border-strong)',
                                      color: 'var(--ms-fg)',
                                    }}
                                  />
                                </label>
                              )}
                            </>
                          )}

                          {/* Trim Toggle */}
                          <label
                            className="inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] cursor-pointer select-none"
                            style={{
                              borderColor: 'var(--ms-border)',
                              backgroundColor: rule.trim
                                ? 'var(--ms-surface-subtle)'
                                : 'transparent',
                              color: 'var(--ms-fg)',
                            }}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Trim whitespace for ${field.path}`}
                              checked={rule.trim}
                              onChange={(e) =>
                                updateRule(field.path, (prev) => ({
                                  ...prev,
                                  trim: e.target.checked,
                                }))
                              }
                            />
                            <span>Trim</span>
                          </label>

                          {/* Casing Selector */}
                          <select
                            aria-label={`Casing for ${field.path}`}
                            value={rule.casing}
                            onChange={(e) =>
                              updateRule(field.path, (prev) => ({
                                ...prev,
                                casing: e.target.value as CasingMode,
                              }))
                            }
                            className="h-7 rounded border px-1.5 text-[11px]"
                            style={{
                              backgroundColor: 'var(--ms-ground)',
                              borderColor: 'var(--ms-border-strong)',
                              color: 'var(--ms-fg)',
                            }}
                          >
                            <option value="none">Case: none</option>
                            <option value="upper">UPPER</option>
                            <option value="lower">lower</option>
                          </select>

                          {/* Date Format Input (only for date fields) */}
                          {field.type === 'date' && (
                            <input
                              type="text"
                              aria-label={`Date format for ${field.path}`}
                              value={rule.date_format ?? ''}
                              onChange={(e) =>
                                updateRule(field.path, (prev) => ({
                                  ...prev,
                                  date_format: e.target.value || null,
                                }))
                              }
                              placeholder="YYYY-MM-DD"
                              className="ms-mono h-7 w-28 rounded border px-2 text-xs"
                              style={{
                                backgroundColor: 'var(--ms-ground)',
                                borderColor: 'var(--ms-border-strong)',
                                color: 'var(--ms-fg)',
                              }}
                              title="Date output format (defaults to ISO-8601 YYYY-MM-DD)"
                            />
                          )}

                          {/* Fallback Default Value */}
                          <input
                            type="text"
                            aria-label={`Default fallback for ${field.path}`}
                            value={rule.default_value === null ? '' : String(rule.default_value)}
                            onChange={(e) =>
                              updateRule(field.path, (prev) => ({
                                ...prev,
                                default_value: e.target.value === '' ? null : e.target.value,
                              }))
                            }
                            placeholder="Fallback default..."
                            className="ms-mono h-7 w-28 rounded border px-2 text-xs"
                            style={{
                              backgroundColor: 'var(--ms-ground)',
                              borderColor: 'var(--ms-border)',
                              color: 'var(--ms-fg)',
                            }}
                          />
                        </div>

                        {!rule.use_constant &&
                          rule.source_columns.some(
                            (col) => col !== '' && !activeTable.headers.includes(col),
                          ) && (
                            <div
                              data-testid={`missing-col-warning-${field.path}`}
                              className="mt-1.5 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--ms-danger-soft)',
                                borderColor: 'var(--ms-danger)',
                                color: 'var(--ms-danger)',
                              }}
                            >
                              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>
                                Missing source column:{' '}
                                <span className="ms-mono">
                                  {rule.source_columns
                                    .filter((col) => col !== '' && !activeTable.headers.includes(col))
                                    .join(', ')}
                                </span>
                              </span>
                            </div>
                          )}
                      </td>

                      {/* Col 3: Live Sample Preview (Row 1) */}
                      <td className="px-3 py-2.5 align-top">
                        <div className="flex flex-col gap-1">
                          <span
                            data-testid={`sample-value-${field.path}`}
                            className={`ms-mono text-xs break-all ${formattedSample.isNull ? 'italic' : ''}`}
                            style={{
                              color: formattedSample.isNull
                                ? 'var(--ms-fg-muted)'
                                : 'var(--ms-fg)',
                            }}
                          >
                            {loadingPreview && !preview ? '…' : formattedSample.text}
                          </span>

                          {fieldError && (
                            <span
                              data-testid={`error-pill-${field.path}`}
                              title={fieldError.sample_message}
                              className="ms-mono inline-flex w-fit items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--ms-danger-soft)',
                                borderColor: 'var(--ms-danger)',
                                color: 'var(--ms-danger)',
                              }}
                            >
                              <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>
                                ERR:{' '}
                                {fieldError.sample_raw_value === null ||
                                fieldError.sample_raw_value === undefined
                                  ? 'missing'
                                  : `"${String(fieldError.sample_raw_value)}"`}{' '}
                                ({fieldError.count} {fieldError.count === 1 ? 'row' : 'rows'})
                              </span>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
        </div>
      </main>
    </div>
  );
}
