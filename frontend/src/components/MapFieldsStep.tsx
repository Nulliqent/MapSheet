import { AlertCircle } from 'lucide-react';
import { useMapFieldsState } from '../hooks/useMapFieldsState';
import type { FieldMappingRule, SelectedSourceTable, TargetSchema } from '../types/domain';
import { FieldMappingTable } from './FieldMappingTable';
import { JsonTreeMapper } from './JsonTreeMapper';
import { MapFieldsHeaderBar } from './MapFieldsHeaderBar';
import { MapFieldsRail } from './MapFieldsRail';
import { ProfileMatchBar } from './ProfileMatchBar';
import { ResponsiveRail } from './ResponsiveRail';

interface MapFieldsStepProps {
  schema: TargetSchema | null;
  selectedTables: SelectedSourceTable[];
  tableMappings: Record<string, FieldMappingRule[]>;
  onTableMappingsChange: (next: Record<string, FieldMappingRule[]>) => void;
  onGoToStep: (step: 1 | 2) => void;
}

function EmptyPrerequisiteNotice({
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

export function MapFieldsStep({
  schema,
  selectedTables,
  tableMappings,
  onTableMappingsChange,
  onGoToStep,
}: MapFieldsStepProps) {
  const state = useMapFieldsState({
    schema,
    selectedTables,
    tableMappings,
    onTableMappingsChange,
  });

  if (!schema) {
    return (
      <EmptyPrerequisiteNotice
        title="No Target Schema Selected"
        message="Create or select a Target Schema in Step 1 before mapping Source Table columns."
        buttonLabel="Go to Step 1: Target Schema"
        onAction={() => onGoToStep(1)}
      />
    );
  }

  if (selectedTables.length === 0 || !state.activeTable) {
    return (
      <EmptyPrerequisiteNotice
        title="No Source Tables Selected"
        message="Upload an .xlsx Source File and select at least one Source Table in Step 2 to start mapping fields."
        buttonLabel="Go to Step 2: Upload & Tables"
        onAction={() => onGoToStep(2)}
      />
    );
  }

  const sampleRecord = state.preview?.records[0];

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden lg:flex-row">
      <ResponsiveRail
        title="Source Tables"
        count={selectedTables.length}
        detail={<span className="ms-mono">{state.activeTable.sheet}</span>}
      >
      <MapFieldsRail
        selectedTables={selectedTables}
        activeTable={state.activeTable}
        totalSchemaFields={schema.fields.length}
        tableMappings={tableMappings}
        mappedColumnsSet={state.mappedColumnsSet}
        newColumnsSet={state.newColumnsSet}
        missingColumnsList={state.missingColumnsList}
        onSelectTable={state.setActiveTableId}
      />
      </ResponsiveRail>

      <main className="flex min-h-0 flex-1 flex-col min-w-0 overflow-hidden">
        <MapFieldsHeaderBar
          activeTable={state.activeTable}
          schema={schema}
          viewMode={state.viewMode}
          mappedFieldCount={state.mappedFieldCount}
          preview={state.preview}
          onViewModeChange={state.setViewMode}
        />

        <ProfileMatchBar
          schemaId={schema.id}
          activeTable={state.activeTable}
          currentRules={schema.fields.map((field) => state.getRuleForField(field))}
          matches={state.profileMatches}
          selectedMatchId={state.selectedMatchId}
          appliedProfile={state.appliedProfile}
          onSelectMatchId={state.setSelectedMatchId}
          onApplyMatch={(match) => state.applyProfileToActiveTable(match.profile)}
          onProfileSaved={state.handleProfileSaved}
          onProfileImported={state.handleProfileImported}
          onProfileDeleted={state.handleProfileDeleted}
        />

        {state.previewError && (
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
            <span>{state.previewError}</span>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-auto p-3 md:p-4">
          {state.viewMode === 'json-tree' ? (
            <JsonTreeMapper
              fields={schema.fields}
              sourceHeaders={state.activeTable.headers}
              getRuleForField={state.getRuleForField}
              onUpdateRule={state.updateRule}
              sampleRecord={sampleRecord}
              fieldErrorSummary={state.preview?.field_error_summary ?? {}}
              loadingPreview={state.loadingPreview}
              hasPreview={state.preview !== null}
            />
          ) : (
            <FieldMappingTable
              fields={schema.fields}
              sourceHeaders={state.activeTable.headers}
              getRuleForField={state.getRuleForField}
              onUpdateRule={state.updateRule}
              sampleRecord={sampleRecord}
              fieldErrorSummary={state.preview?.field_error_summary ?? {}}
              loadingPreview={state.loadingPreview}
              hasPreview={state.preview !== null}
            />
          )}
        </div>
      </main>
    </div>
  );
}
