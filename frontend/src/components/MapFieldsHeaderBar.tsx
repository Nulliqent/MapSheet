import { AlertCircle, Braces, CheckCircle2, Table2 } from 'lucide-react';
import type { SelectedSourceTable, TargetSchema, TransformPreviewResponse } from '../types/domain';

interface MapFieldsHeaderBarProps {
  activeTable: SelectedSourceTable;
  schema: TargetSchema;
  viewMode: 'table' | 'json-tree';
  mappedFieldCount: number;
  preview: TransformPreviewResponse | null;
  onViewModeChange: (mode: 'table' | 'json-tree') => void;
}

export function MapFieldsHeaderBar({
  activeTable,
  schema,
  viewMode,
  mappedFieldCount,
  preview,
  onViewModeChange,
}: MapFieldsHeaderBarProps) {
  const hasInvalid = Boolean(preview && preview.invalid_rows > 0);

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-3 py-2.5 shrink-0 md:px-4"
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

      <div className="flex flex-wrap items-center gap-2">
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
            onClick={() => onViewModeChange('table')}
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
            onClick={() => onViewModeChange('json-tree')}
            className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: viewMode === 'json-tree' ? 'var(--ms-primary)' : 'transparent',
              color: viewMode === 'json-tree' ? 'var(--ms-primary-fg)' : 'var(--ms-fg-muted)',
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
              backgroundColor: hasInvalid ? 'var(--ms-danger-soft)' : 'var(--ms-success-soft)',
              borderColor: hasInvalid ? 'var(--ms-danger)' : 'var(--ms-success)',
              color: hasInvalid ? 'var(--ms-danger)' : 'var(--ms-success)',
            }}
          >
            {hasInvalid ? (
              <>
                <AlertCircle className="h-3 w-3" aria-hidden="true" />
                <span>
                  {preview.valid_rows}/{preview.total_rows} valid · {preview.invalid_rows} invalid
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
  );
}
