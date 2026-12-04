import type { ReactNode } from 'react';
import { AlertCircle, Code2, Table2 } from 'lucide-react';
import type { CompareResultsViewMode } from '../types/jsonCompare';

interface JsonDiffResultsPaneProps {
  resultsView: CompareResultsViewMode;
  onResultsViewChange: (view: CompareResultsViewMode) => void;
  totalRows: number;
  exportError: string | null;
  exportControls: ReactNode;
  children: ReactNode;
}

export function JsonDiffResultsPane({
  resultsView,
  onResultsViewChange,
  totalRows,
  exportError,
  exportControls,
  children,
}: JsonDiffResultsPaneProps) {
  return (
    <section
      aria-label="Diff results"
      className="flex min-w-0 shrink-0 flex-col rounded-md border overflow-hidden"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2"
        style={{
          backgroundColor: 'var(--ms-surface-subtle)',
          borderColor: 'var(--ms-border)',
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Results view"
            className="inline-flex items-center rounded border p-0.5"
            style={{
              backgroundColor: 'var(--ms-ground)',
              borderColor: 'var(--ms-border)',
            }}
          >
            <button
              type="button"
              aria-pressed={resultsView === 'table'}
              onClick={() => onResultsViewChange('table')}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: resultsView === 'table' ? 'var(--ms-surface)' : 'transparent',
                color: resultsView === 'table' ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
              }}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Record Diff Table</span>
            </button>
            <button
              type="button"
              aria-pressed={resultsView === 'json'}
              onClick={() => onResultsViewChange('json')}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: resultsView === 'json' ? 'var(--ms-surface)' : 'transparent',
                color: resultsView === 'json' ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
              }}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sorted Side-by-Side JSON</span>
            </button>
          </div>

          <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
            {totalRows} {totalRows === 1 ? 'record' : 'records'}
          </span>
        </div>

        {exportControls}
      </div>

      {exportError && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b px-4 py-2 text-xs font-medium"
          style={{
            backgroundColor: 'var(--ms-danger-soft)',
            borderColor: 'var(--ms-danger)',
            color: 'var(--ms-danger)',
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{exportError}</span>
        </div>
      )}

      {children}
    </section>
  );
}
