import type {
  CompareFilterMode,
  ComparedRecord,
  CompareRecordStatus,
  FieldDiffKind,
} from '../types/jsonCompare';
import { formatDiffValue } from '../utils/jsonCompare';

interface JsonDiffResultsPaneProps {
  records: ComparedRecord[];
  filterMode: CompareFilterMode;
}

const STATUS_META: Record<
  CompareRecordStatus,
  { label: string; bg: string; fg: string }
> = {
  identical: {
    label: 'IDENTICAL',
    bg: 'var(--ms-success-soft)',
    fg: 'var(--ms-success)',
  },
  changed: {
    label: 'CHANGED',
    bg: 'var(--ms-warning-soft)',
    fg: 'var(--ms-warning)',
  },
  added: {
    label: 'ADDED IN B',
    bg: 'var(--ms-primary-soft)',
    fg: 'var(--ms-primary)',
  },
  removed: {
    label: 'REMOVED FROM B',
    bg: 'var(--ms-danger-soft)',
    fg: 'var(--ms-danger)',
  },
};

const KIND_COLOR: Record<FieldDiffKind, string> = {
  changed: 'var(--ms-warning)',
  added: 'var(--ms-primary)',
  removed: 'var(--ms-danger)',
};

function emptyFilterMessage(filterMode: CompareFilterMode): string {
  if (filterMode === 'changes') return 'No changed, added, or removed records match this filter.';
  if (filterMode === 'identical') return 'No identical records match this filter.';
  return 'No records to display.';
}

function buildKeyedFieldDiffs(recordKey: string, diffs: ComparedRecord['fieldDiffs']) {
  const counts = new Map<string, number>();
  return diffs.map((diff) => {
    const base = `${recordKey}::${diff.path}::${diff.kind}`;
    const occurrence = counts.get(base) ?? 0;
    counts.set(base, occurrence + 1);
    return {
      key: occurrence === 0 ? base : `${base}#${occurrence}`,
      diff,
    };
  });
}

export function JsonDiffResultsPane({ records, filterMode }: JsonDiffResultsPaneProps) {
  return (
    <section
      aria-label="Diff results"
      className="flex flex-col rounded-md border overflow-hidden"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <div
        className="flex items-center justify-between border-b px-4 py-2"
        style={{
          backgroundColor: 'var(--ms-surface-subtle)',
          borderColor: 'var(--ms-border)',
        }}
      >
        <h2
          className="text-xs font-semibold uppercase tracking-wide"
          style={{ color: 'var(--ms-fg)' }}
        >
          Semantic Diff Records
        </h2>
        <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
          {records.length} {records.length === 1 ? 'record' : 'records'}
        </span>
      </div>

      {records.length === 0 ? (
        <div
          className="px-4 py-8 text-center text-xs"
          style={{ color: 'var(--ms-fg-muted)' }}
        >
          {emptyFilterMessage(filterMode)}
        </div>
      ) : (
        <div className="divide-y" style={{ borderColor: 'var(--ms-border)' }}>
          {records.map((record) => {
            const meta = STATUS_META[record.status];
            const keyedDiffs = buildKeyedFieldDiffs(record.key, record.fieldDiffs);
            return (
              <div
                key={record.key}
                className="px-4 py-2.5 text-xs"
                style={{ borderColor: 'var(--ms-border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="ms-mono font-semibold"
                      style={{ color: 'var(--ms-fg)' }}
                    >
                      {record.key}
                    </span>
                    <span
                      className="ms-mono rounded px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{ backgroundColor: meta.bg, color: meta.fg }}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                    {record.fieldDiffs.length}{' '}
                    {record.fieldDiffs.length === 1 ? 'difference' : 'differences'}
                  </span>
                </div>

                {keyedDiffs.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {keyedDiffs.map(({ key, diff }) => (
                      <li
                        key={key}
                        className="flex flex-wrap items-baseline gap-2 rounded border px-2.5 py-1.5 ms-mono text-[11px]"
                        style={{
                          backgroundColor: 'var(--ms-ground)',
                          borderColor: 'var(--ms-border)',
                        }}
                      >
                        <span
                          className="font-semibold uppercase text-[10px]"
                          style={{ color: KIND_COLOR[diff.kind] }}
                        >
                          {diff.kind}
                        </span>
                        <span className="font-semibold" style={{ color: 'var(--ms-fg)' }}>
                          {diff.path}
                        </span>
                        <span style={{ color: 'var(--ms-danger)' }}>
                          {formatDiffValue(diff.before)}
                        </span>
                        <span aria-hidden="true" style={{ color: 'var(--ms-fg-muted)' }}>
                          →
                        </span>
                        <span style={{ color: 'var(--ms-success)' }}>
                          {formatDiffValue(diff.after)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
