import { AlertCircle } from 'lucide-react';
import { usePreviewExportState } from '../hooks/usePreviewExportState';
import type {
  FieldMappingRule,
  SelectedSourceTable,
  TargetSchema,
  WorkspaceStep,
} from '../types/domain';
import { JsonPreviewPane } from './JsonPreviewPane';
import { OutputPaneHeader } from './OutputPaneHeader';
import { OutputRecordsTable } from './OutputRecordsTable';
import { PreviewSummaryBar } from './PreviewSummaryBar';
import { Step4IgnoredRowsTable } from './Step4IgnoredRowsTable';

interface PreviewExportStepProps {
  schema: TargetSchema | null;
  selectedTables: SelectedSourceTable[];
  tableMappings: Record<string, FieldMappingRule[]>;
  onSelectedTablesChange?: (next: SelectedSourceTable[]) => void;
  onGoToStep: (step: WorkspaceStep) => void;
}

function EmptyStateCard({
  title,
  message,
  buttonLabel,
  onAction,
}: {
  title: string;
  message: string;
  buttonLabel: string;
  onAction: () => void;
}) {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div
        className="max-w-md rounded-md border p-6 text-center"
        style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
      >
        <h2 className="text-base font-semibold" style={{ color: 'var(--ms-fg)' }}>
          {title}
        </h2>
        <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ms-fg-muted)' }}>
          {message}
        </p>
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer"
          style={{ backgroundColor: 'var(--ms-primary)', color: 'var(--ms-primary-fg)' }}
        >
          {buttonLabel}
        </button>
      </div>
    </main>
  );
}

function isManualIgnoredRow(
  selectedTables: SelectedSourceTable[],
  tableId: string,
  rowNumber: number,
): boolean {
  const tableObj = selectedTables.find((t) => t.id === tableId);
  return Boolean(tableObj?.ignore_rules?.manual_rows.includes(rowNumber));
}

export function PreviewExportStep({
  schema,
  selectedTables,
  tableMappings,
  onSelectedTablesChange,
  onGoToStep,
}: PreviewExportStepProps) {
  const state = usePreviewExportState({
    schema,
    selectedTables,
    tableMappings,
    onSelectedTablesChange,
  });

  if (!schema) {
    return (
      <EmptyStateCard
        title="No Target Schema Selected"
        message="Create or select a Target Schema before previewing and exporting Output Records."
        buttonLabel="Go to Target Schema"
        onAction={() => onGoToStep(1)}
      />
    );
  }

  if (selectedTables.length === 0) {
    return (
      <EmptyStateCard
        title="No Source Tables Selected"
        message="Upload one or more .xlsx Source Files and select at least one Source Table to preview and export."
        buttonLabel="Go to Upload & Tables"
        onAction={() => onGoToStep(2)}
      />
    );
  }

  const onRestoreManualRow = onSelectedTablesChange ? state.handleRestoreManualRow : undefined;
  const onRemoveColumnRule = onSelectedTablesChange ? state.handleRemoveColumnRule : undefined;
  const isIgnoredView = state.viewMode === 'ignored';
  const alertMessage = state.loadError ?? state.exportError;
  const sectionLabel = isIgnoredView ? 'Ignored Rows table' : 'Output Records table';

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <PreviewSummaryBar
        totalRows={state.totalRows}
        selectedTableCount={selectedTables.length}
        validRows={state.validRows}
        invalidRows={state.invalidRows}
        ignoredCount={state.ignoredCount}
        viewMode={state.viewMode}
        exportMode={state.exportMode}
        exportingAction={state.exportingAction}
        copied={state.copied}
        onViewModeChange={state.handleViewModeChange}
        onExportModeChange={state.setExportMode}
        onCopyJson={() => void state.handleCopyJson()}
        onDownloadJson={() => void state.handleDownloadJson()}
      />

      {alertMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b px-4 py-2 text-xs"
          style={{ backgroundColor: 'var(--ms-danger-soft)', borderColor: 'var(--ms-danger)', color: 'var(--ms-danger)' }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{alertMessage}</span>
        </div>
      )}

      {state.fieldErrorEntries.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2 border-b px-4 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--ms-surface-subtle)', borderColor: 'var(--ms-border)' }}
        >
          <span className="font-medium" style={{ color: 'var(--ms-fg-muted)' }}>
            Validation issues:
          </span>
          {state.fieldErrorEntries.map(([path, summary]) => (
            <span
              key={path}
              title={summary.sample_message}
              className="inline-flex items-center gap-1 rounded border px-2 py-0.5 ms-mono text-[11px]"
              style={{ backgroundColor: 'var(--ms-danger-soft)', borderColor: 'var(--ms-danger)', color: 'var(--ms-danger)' }}
            >
              <span>{path}</span>
              <span>({summary.count})</span>
            </span>
          ))}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        <section
          aria-label={sectionLabel}
          className="flex min-h-0 flex-col border-r lg:col-span-7"
          style={{ borderColor: 'var(--ms-border)', backgroundColor: 'var(--ms-ground)' }}
        >
          <OutputPaneHeader
            viewMode={state.viewMode}
            ignoredCount={state.ignoredCount}
            ignoredRowsLength={state.ignoredRows.length}
            filteredTotal={state.filteredTotal}
            startIndex={state.startIndex}
            endIndex={state.endIndex}
            page={state.page}
            totalPages={state.totalPages}
            loading={state.loading}
            onPrevPage={() => state.setPage((p) => Math.max(1, p - 1))}
            onNextPage={() => state.setPage((p) => Math.min(state.totalPages, p + 1))}
          />

          <div className="min-h-0 flex-1 overflow-auto">
            {isIgnoredView ? (
              <Step4IgnoredRowsTable
                ignoredRows={state.ignoredRows}
                canRestoreManualRow={(item) => isManualIgnoredRow(selectedTables, item.table_id, item.row_number)}
                onRestoreManualRow={onRestoreManualRow}
                onRemoveColumnRule={onRemoveColumnRule}
              />
            ) : (
              <OutputRecordsTable
                fields={schema.fields}
                records={state.records}
                rowMeta={state.rowMeta}
                startIndex={state.startIndex}
                loading={state.loading}
                hasPreview={state.preview !== null}
                onlyErrors={state.onlyErrors}
              />
            )}
          </div>
        </section>

        <JsonPreviewPane
          page={state.page}
          recordCount={state.previewJsonRecords.length}
          pretty={state.pretty}
          exportMode={state.exportMode}
          invalidRows={state.invalidRows}
          jsonTokens={state.jsonTokens}
          onPrettyChange={state.setPretty}
        />
      </div>
    </main>
  );
}
