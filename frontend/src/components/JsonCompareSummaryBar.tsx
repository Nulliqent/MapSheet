import { AlertCircle } from 'lucide-react';
import type { CompareFilterMode, CompareResult } from '../types/jsonCompare';
import { MAX_JSON_DEPTH } from '../utils/jsonCompare';
import {
  ComparisonVerdictBadge,
  KeyWarningBadge,
  SummaryCountPill,
} from './JsonCompareSummaryBadges';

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

function getFilterPillStyle(active: boolean) {
  return {
    backgroundColor: active ? 'var(--ms-surface)' : 'transparent',
    color: active ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
  };
}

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
      className="flex shrink-0 flex-col gap-2 rounded-md border px-4 py-3"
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
          <ComparisonVerdictBadge
            isIdentical={isIdentical}
            totalDiffRecords={totalDiffRecords}
          />

          <SummaryCountPill
            count={counts.identical}
            label="Same"
            active
            activeBg="var(--ms-success-soft)"
            activeFg="var(--ms-success)"
          />
          <SummaryCountPill
            count={counts.changed}
            label="Changed"
            active={counts.changed > 0}
            activeBg="var(--ms-warning-soft)"
            activeFg="var(--ms-warning)"
          />
          <SummaryCountPill
            count={counts.added}
            label="Added"
            active={counts.added > 0}
            activeBg="var(--ms-primary-soft)"
            activeFg="var(--ms-primary)"
          />
          <SummaryCountPill
            count={counts.removed}
            label="Removed"
            active={counts.removed > 0}
            activeBg="var(--ms-danger-soft)"
            activeFg="var(--ms-danger)"
          />

          <KeyWarningBadge count={duplicateKeyCount} noun="duplicate key" />
          <KeyWarningBadge count={missingKeyCount} noun="missing key" />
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
          {FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              aria-pressed={filter.id === filterMode}
              onClick={() => onFilterModeChange(filter.id)}
              className="rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
              style={getFilterPillStyle(filter.id === filterMode)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
