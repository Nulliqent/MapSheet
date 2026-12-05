import { useRef } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import type { TargetSchema } from '../types/domain';

interface TargetSchemaRailProps {
  schemas: TargetSchema[];
  loading: boolean;
  activeId: string | null;
  onNew: () => void;
  onSelect: (schema: TargetSchema) => void;
  onDelete: (id: string) => void;
  onImportFile: (file: File) => void;
}

function RailBody({
  schemas,
  loading,
  activeId,
  onSelect,
  onDelete,
}: Pick<TargetSchemaRailProps, 'schemas' | 'loading' | 'activeId' | 'onSelect' | 'onDelete'>) {
  if (loading) {
    return (
      <div className="space-y-2 py-2">
        <div className="h-9 rounded animate-pulse" style={{ backgroundColor: 'var(--ms-surface-subtle)' }} />
        <div className="h-9 rounded animate-pulse" style={{ backgroundColor: 'var(--ms-surface-subtle)' }} />
      </div>
    );
  }
  if (schemas.length === 0) {
    return (
      <p
        className="rounded border border-dashed p-3 text-xs leading-relaxed"
        style={{ borderColor: 'var(--ms-border-strong)', color: 'var(--ms-fg-muted)' }}
      >
        No saved Target Schemas yet. Create one or import a schema JSON file.
      </p>
    );
  }
  return (
    <>
      {schemas.map((schema) => {
        const active = schema.id === activeId;
        return (
          <div
            key={schema.id}
            className="group flex items-center justify-between rounded border px-2.5 py-2 transition-colors duration-150"
            style={{
              backgroundColor: active ? 'var(--ms-primary-soft)' : 'transparent',
              borderColor: active ? 'var(--ms-primary)' : 'transparent',
            }}
          >
            <button
              type="button"
              onClick={() => onSelect(schema)}
              className="flex flex-1 flex-col items-start text-left min-w-0 cursor-pointer"
            >
              <span className="truncate w-full text-xs font-semibold" style={{ color: 'var(--ms-fg)' }}>
                {schema.name}
              </span>
              <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                {schema.fields.length} field{schema.fields.length === 1 ? '' : 's'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onDelete(schema.id)}
              aria-label={`Delete ${schema.name}`}
              className="ml-1 rounded p-1 opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
              style={{ color: 'var(--ms-danger)' }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </>
  );
}

export function TargetSchemaRail(props: TargetSchemaRailProps) {
  const { schemas, onNew, onImportFile } = props;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) onImportFile(file);
  };

  return (
    <aside
      className="flex w-72 shrink-0 lg:w-64 xl:w-72 flex-col border-r p-3"
      style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ms-fg-muted)' }}>
          Target Schemas ({schemas.length})
        </h2>
        <button
          type="button"
          onClick={onNew}
          className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
          style={{ backgroundColor: 'var(--ms-primary-soft)', color: 'var(--ms-primary)' }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>New</span>
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-1 overflow-y-auto">
        <RailBody {...props} />
      </div>
      <div className="mt-3 pt-3 border-t" style={{ borderColor: 'var(--ms-border)' }}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Import Target Schema JSON"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
          style={{
            borderColor: 'var(--ms-border-strong)',
            color: 'var(--ms-fg)',
            backgroundColor: 'var(--ms-surface-subtle)',
          }}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Import Schema JSON</span>
        </button>
      </div>
    </aside>
  );
}
