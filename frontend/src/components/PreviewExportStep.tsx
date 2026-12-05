import type { Dispatch, SetStateAction } from 'react';
import { usePreviewExportState } from '../hooks/usePreviewExportState';
import type {
  FieldMappingRule,
  SelectedSourceTable,
  SendToCompareTarget,
  Step4PreviewSettings,
  TargetSchema,
  WorkspaceStep,
} from '../types/domain';
import { JsonPreviewPane } from './JsonPreviewPane';
import { OutputPaneHeader } from './OutputPaneHeader';
import { OutputRecordsTable } from './OutputRecordsTable';
import { PreviewEmptyStateCard } from './PreviewEmptyStateCard';
import { PreviewSummaryBar } from './PreviewSummaryBar';
import { PreviewValidationBanners } from './PreviewValidationBanners';
import { Step4IgnoredRowsTable } from './Step4IgnoredRowsTable';

interface PreviewExportStepProps {
  schema: TargetSchema | null;
  selectedTables: SelectedSourceTable[];
  tableMappings: Record<string, FieldMappingRule[]>;
  hasBaselineData?: boolean;
  step4Settings?: Step4PreviewSettings;
  onStep4SettingsChange?: Dispatch<SetStateAction<Step4PreviewSettings>>;
  onSelectedTablesChange?: (next: SelectedSourceTable[]) => void;
  onGoToStep: (step: WorkspaceStep) => void;
  onSendToJsonCompare?: (
    jsonText: string,
    target: SendToCompareTarget,
    filename: string,
  ) => void;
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
  hasBaselineData = false,
  step4Settings,
  onStep4SettingsChange,
  onSelectedTablesChange,
  onGoToStep,
  onSendToJsonCompare,
}: PreviewExportStepProps) {
  const state = usePreviewExportState({
    schema,
    selectedTables,
    tableMappings,
    settings: step4Settings,
    onSettingsChange: onStep4SettingsChange,
    onSelectedTablesChange,
    onSendToJsonCompare,
  });

  if (!schema) {
    return (
      <PreviewEmptyStateCard
        title="No Target Schema Selected"
        message="Create or select a Target Schema before previewing and exporting Output Records."
        buttonLabel="Go to Target Schema"
        onAction={() => onGoToStep(1)}
      />
    );
  }

  if (selectedTables.length === 0) {
    return (
      <PreviewEmptyStateCard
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
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:overflow-hidden">
      <PreviewSummaryBar
        totalRows={state.totalRows}
        selectedTableCount={state.scopedTableCount}
        validRows={state.validRows}
        invalidRows={state.invalidRows}
        ignoredCount={state.ignoredCount}
        viewMode={state.viewMode}
        scope={state.effectiveScope}
        scopeOptions={state.scopeOptions}
        exportMode={state.exportMode}
        exportingAction={state.exportingAction}
        copied={state.copied}
        hasBaselineData={hasBaselineData}
        onViewModeChange={state.handleViewModeChange}
        onScopeChange={state.handleScopeChange}
        onExportModeChange={state.setExportMode}
        onCopyJson={() => void state.handleCopyJson()}
        onDownloadJson={() => void state.handleDownloadJson()}
        onSendToJsonCompare={
          onSendToJsonCompare
            ? (target) => void state.handleSendToCompare(target)
            : undefined
        }
      />

      <PreviewValidationBanners
        alertMessage={alertMessage}
        fieldErrorEntries={state.fieldErrorEntries}
      />

      <div className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-12">
        <section
          aria-label={sectionLabel}
          className="flex h-[min(70vh,40rem)] min-h-0 flex-col border-b lg:col-span-7 lg:h-auto lg:border-b-0 lg:border-r"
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
                canRestoreManualRow={(item) =>
                  isManualIgnoredRow(selectedTables, item.table_id, item.row_number)
                }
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
          previewTruncated={state.jsonPreviewTruncated}
          previewShownChars={state.jsonPreviewShownChars}
          previewTotalChars={state.jsonPreviewTotalChars}
          onPrettyChange={state.setPretty}
        />
      </div>
    </main>
  );
}
