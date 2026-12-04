import { Braces, FileJson, Plus } from 'lucide-react';

interface TargetSchemaEmptyStateProps {
  onNew: () => void;
  onPasteSample: () => void;
}

export function TargetSchemaEmptyState({ onNew, onPasteSample }: TargetSchemaEmptyStateProps) {
  return (
    <div
      className="mx-auto my-auto max-w-lg rounded-md border p-8 text-center"
      style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
    >
      <div
        className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-md border"
        style={{
          backgroundColor: 'var(--ms-primary-soft)',
          borderColor: 'var(--ms-border)',
          color: 'var(--ms-primary)',
        }}
      >
        <FileJson className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-semibold" style={{ color: 'var(--ms-fg)' }}>
        Create your first Target Schema
      </h1>
      <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--ms-fg-muted)' }}>
        Define the fixed JSON structure each Output Record must match — either visually with dot-paths or by pasting a sample JSON object.
      </p>
      <div className="mt-6 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onNew}
          className="flex items-center gap-1.5 rounded px-4 py-2 text-xs font-semibold transition-colors duration-150 cursor-pointer"
          style={{ backgroundColor: 'var(--ms-primary)', color: 'var(--ms-primary-fg)' }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Target Schema</span>
        </button>
        <button
          type="button"
          onClick={onPasteSample}
          className="flex items-center gap-1.5 rounded border px-4 py-2 text-xs font-semibold transition-colors duration-150 cursor-pointer"
          style={{
            borderColor: 'var(--ms-border-strong)',
            backgroundColor: 'var(--ms-surface-subtle)',
            color: 'var(--ms-fg)',
          }}
        >
          <Braces className="h-4 w-4" aria-hidden="true" />
          <span>Paste Sample JSON</span>
        </button>
      </div>
    </div>
  );
}
