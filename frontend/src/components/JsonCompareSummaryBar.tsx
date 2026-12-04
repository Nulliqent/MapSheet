import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { CompareFilterMode, CompareResult } from '../types/jsonCompare';
import { MAX_JSON_DEPTH } from '../utils/jsonCompare';

interface JsonCompareSummaryBarProps {
  result: CompareResult;
  filterMode: CompareFilterMode;
  onFilterModeChange: (mode: CompareFilterMode) => void;
}

const FILTERS: { id: CompareFilterMode; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'changes', label: 'Changes Only' },
  { id: 'identical', label: 'Identical' },
];

export function JsonCompareSummaryBar({
  result,
  filterMode,
  onFilterModeChange,
}: JsonCompareSummaryBarProps) {
  const { counts, isIdentical, depthExceeded, duplicateKeyCount, missingKeyCount } = result;
  const totalDiffRecords = counts.changed + counts.added + counts.removed;

  return (
    <section
      aria-label="Comparison summary"
      className="flex flex-col gap-2 rounded-md border px-4 py-3"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      {depthExceeded && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: 'var(--ms-danger-soft)',
            borderColor: 'var(--ms-danger)',
            color: 'var(--ms-danger)',
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Maximum nesting depth of {MAX_JSON_DEPTH} levels exceeded. Deep comparison halted safely.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {isIdentical ? (
            <div
              role="status"
              className="inline-flex items-center gap-1.5 rounded border px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--ms-success-soft)',
                borderColor: 'var(--ms-success)',
                color: 'var(--ms-success)',
              }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Data is identical</span>
            </div>
          ) : (
            <div
              role="status"
              className="inline-flex items-center gap-1.5 rounded border px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--ms-warning-soft)',
                borderColor: 'var(--ms-warning)',
                color: 'var(--ms-warning)',
              }}
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {totalDiffRecords} {totalDiffRecords === 1 ? 'record has' : 'records have'} differences
              </span>
            </div>
          )}

          <span
            className="ms-mono rounded px-2 py-0.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--ms-success-soft)',
              color: 'var(--ms-success)',
            }}
          >
            {counts.identical} Same
          </span>
          <span
            className="ms-mono rounded px-2 py-0.5 text-xs font-medium"
            style={{
              backgroundColor: counts.changed > 0 ? 'var(--ms-warning-soft)' : 'var(--ms-surface-subtle)',
              color: counts.changed > 0 ? 'var(--ms-warning)' : 'var(--ms-fg-muted)',
            }}
          >
            {counts.changed} Changed
          </span>
          <span
            className="ms-mono rounded px-2 py-0.5 text-xs font-medium"
            style={{
              backgroundColor: counts.added > 0 ? 'var(--ms-primary-soft)' : 'var(--ms-surface-subtle)',
              color: counts.added > 0 ? 'var(--ms-primary)' : 'var(--ms-fg-muted)',
            }}
          >
            {counts.added} Added
          </span>
          <span
            className="ms-mono rounded px-2 py-0.5 text-xs font-medium"
            style={{
              backgroundColor: counts.removed > 0 ? 'var(--ms-danger-soft)' : 'var(--ms-surface-subtle)',
              color: counts.removed > 0 ? 'var(--ms-danger)' : 'var(--ms-fg-muted)',
            }}
          >
            {counts.removed} Removed
          </span>

          {duplicateKeyCount > 0 && (
            <span
              className="ms-mono inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--ms-warning-soft)',
                borderColor: 'var(--ms-warning)',
                color: 'var(--ms-warning)',
              }}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {duplicateKeyCount} duplicate {duplicateKeyCount === 1 ? 'key' : 'keys'}
              </span>
            </span>
          )}

          {missingKeyCount > 0 && (
            <span
              className="ms-mono inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--ms-warning-soft)',
                borderColor: 'var(--ms-warning)',
                color: 'var(--ms-warning)',
              }}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {missingKeyCount} missing {missingKeyCount === 1 ? 'key' : 'keys'}
              </span>
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter diff records"
          className="inline-flex items-center rounded border p-0.5"
          style={{
            backgroundColor: 'var(--ms-surface-subtle)',
            borderColor: 'var(--ms-border)',
          }}
        >
          {FILTERS.map((filter) => {
            const active = filter.id === filterMode;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={active}
                onClick={() => onFilterModeChange(filter.id)}
                className="rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--ms-surface)' : 'transparent',
                  color: active ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
                }}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
