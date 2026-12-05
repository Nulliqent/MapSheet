import { useState } from 'react';
import { AlertCircle, Braces, CheckCircle2, Download, Save } from 'lucide-react';
import type { TargetSchema } from '../types/domain';
import { useTargetSchemaEditor } from '../hooks/useTargetSchemaEditor';
import { SampleJsonInferPanel } from './SampleJsonInferPanel';
import { TargetSchemaEmptyState } from './TargetSchemaEmptyState';
import { TargetSchemaFieldsTable } from './TargetSchemaFieldsTable';
import { TargetSchemaPreview } from './TargetSchemaPreview';
import { TargetSchemaRail } from './TargetSchemaRail';
import { ResponsiveRail } from './ResponsiveRail';

type SchemaView = 'fields' | 'preview';

const SCHEMA_VIEWS: { id: SchemaView; label: string }[] = [
  { id: 'fields', label: 'Fields' },
  { id: 'preview', label: 'Preview' },
];

function SchemaViewToggle({ view, onChange }: { view: SchemaView; onChange: (view: SchemaView) => void }) {
  return (
    <div
      role="group"
      aria-label="Schema view"
      className="inline-flex items-center rounded border p-0.5"
      style={{ borderColor: 'var(--ms-border)', backgroundColor: 'var(--ms-surface-subtle)' }}
    >
      {SCHEMA_VIEWS.map(({ id, label }) => {
        const active = view === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(id)}
            className="rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: active ? 'var(--ms-surface)' : 'transparent',
              color: active ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

interface TargetSchemaStepProps {
  schemas: TargetSchema[];
  selectedSchemaId: string | null;
  loading: boolean;
  onSelectSchema: (id: string) => void;
  onSchemasChanged: (schemas: TargetSchema[], selectId?: string | null) => void;
}

function StatusBanner({ kind, message }: { kind: 'error' | 'notice'; message: string }) {
  const isError = kind === 'error';
  const token = isError ? 'danger' : 'success';
  const Icon = isError ? AlertCircle : CheckCircle2;
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
      style={{
        backgroundColor: `var(--ms-${token}-soft)`,
        borderColor: `var(--ms-${token})`,
        color: `var(--ms-${token})`,
      }}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function TargetSchemaStep({
  schemas,
  selectedSchemaId,
  loading,
  onSelectSchema,
  onSchemasChanged,
}: TargetSchemaStepProps) {
  const editor = useTargetSchemaEditor({ schemas, selectedSchemaId, onSelectSchema, onSchemasChanged });
  const { showInferPanel, setShowInferPanel } = editor;
  const [view, setView] = useState<SchemaView>('fields');
  const showEmptyState = !loading && schemas.length === 0 && !editor.isDraftNew;

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
      <ResponsiveRail title="Target Schemas" count={schemas.length}>
      <TargetSchemaRail
        schemas={schemas}
        loading={loading}
        activeId={editor.isDraftNew ? null : editor.editingId}
        onNew={() => editor.startNewSchema(false)}
        onSelect={editor.loadSchemaIntoEditor}
        onDelete={editor.remove}
        onImportFile={editor.importJson}
      />
      </ResponsiveRail>
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-4 md:p-6">
        {showEmptyState ? (
          <TargetSchemaEmptyState
            onNew={() => editor.startNewSchema(false)}
            onPasteSample={() => editor.startNewSchema(true)}
          />
        ) : (
          <div className="mx-auto w-full max-w-4xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-semibold" style={{ color: 'var(--ms-fg)' }}>
                  {editor.editingId ? 'Edit Target Schema' : 'New Target Schema'}
                </h1>
                <p className="text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                  Use dot-paths like <span className="ms-mono">product.sku</span> to produce nested JSON objects per Output Record.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SchemaViewToggle view={view} onChange={setView} />
                <button
                  type="button"
                  onClick={() => setShowInferPanel((v) => !v)}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded border px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
                  style={{
                    borderColor: 'var(--ms-border-strong)',
                    backgroundColor: showInferPanel ? 'var(--ms-primary-soft)' : 'var(--ms-surface)',
                    color: showInferPanel ? 'var(--ms-primary)' : 'var(--ms-fg)',
                  }}
                >
                  <Braces className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Paste Sample JSON</span>
                </button>
                <button
                  type="button"
                  onClick={editor.exportJson}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded border px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
                  style={{
                    borderColor: 'var(--ms-border-strong)',
                    backgroundColor: 'var(--ms-surface)',
                    color: 'var(--ms-fg)',
                  }}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  disabled={editor.saving}
                  onClick={editor.save}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: 'var(--ms-primary)', color: 'var(--ms-primary-fg)' }}
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{editor.saving ? 'Saving…' : 'Save Target Schema'}</span>
                </button>
              </div>
            </div>
            {editor.error && <StatusBanner kind="error" message={editor.error} />}
            {editor.notice && <StatusBanner kind="notice" message={editor.notice} />}
            {showInferPanel && (
              <SampleJsonInferPanel
                sampleJson={editor.sampleJson}
                inferring={editor.inferring}
                onChange={editor.setSampleJson}
                onClose={() => setShowInferPanel(false)}
                onInfer={editor.infer}
              />
            )}
            {view === 'fields' ? (
              <TargetSchemaFieldsTable
                name={editor.name}
                fields={editor.fields}
                onNameChange={editor.setName}
                onFieldChange={editor.changeField}
                onRemoveField={editor.removeField}
                onAddField={editor.addField}
              />
            ) : (
              <TargetSchemaPreview name={editor.name} fields={editor.fields} />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
