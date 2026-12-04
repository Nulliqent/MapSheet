import { AlertTriangle } from 'lucide-react';
import type { FieldDiff, FieldDiffKind } from '../types/jsonCompare';
import { formatDiffValue } from '../utils/jsonCompare';

export const MAX_VISIBLE_FIELD_DIFFS = 100;

const KIND_COLOR: Record<FieldDiffKind, string> = {
  changed: 'var(--ms-warning)',
  added: 'var(--ms-primary)',
  removed: 'var(--ms-danger)',
};

const WARNING_NOTICE_STYLE = {
  backgroundColor: 'var(--ms-warning-soft)',
  borderColor: 'var(--ms-warning)',
  color: 'var(--ms-warning)',
};

function buildKeyedFieldDiffs(recordKey: string, diffs: FieldDiff[]) {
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

function FieldDiffTruncationNotice({
  shownCount,
  totalCount,
  onShowMore,
}: {
  shownCount: number;
  totalCount: number;
  onShowMore: () => void;
}) {
  const remaining = totalCount - shownCount;
  const nextBatch = Math.min(MAX_VISIBLE_FIELD_DIFFS, remaining);

  return (
    <div
      role="status"
      className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-[11px] font-medium"
      style={WARNING_NOTICE_STYLE}
    >
      <div className="flex items-center gap-1.5">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Showing {shownCount} of {totalCount} field differences. Download Diff Report JSON for the full list.
        </span>
      </div>
      <button
        type="button"
        onClick={onShowMore}
        className="rounded border px-2 py-0.5 text-[11px] font-semibold transition-colors duration-150 cursor-pointer"
        style={{
          backgroundColor: 'var(--ms-surface)',
          borderColor: 'var(--ms-warning)',
          color: 'var(--ms-fg)',
        }}
      >
        Show next {nextBatch}
      </button>
    </div>
  );
}

interface FieldDiffListProps {
  recordKey: string;
  fieldDiffs: FieldDiff[];
  visibleLimit: number;
  onShowMore: () => void;
}

export function FieldDiffList({
  recordKey,
  fieldDiffs,
  visibleLimit,
  onShowMore,
}: FieldDiffListProps) {
  if (fieldDiffs.length === 0) {
    return (
      <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
        No field differences
      </span>
    );
  }

  const boundedDiffs = fieldDiffs.slice(0, visibleLimit);
  const keyedDiffs = buildKeyedFieldDiffs(recordKey, boundedDiffs);
  const isTruncated = fieldDiffs.length > boundedDiffs.length;

  return (
    <div className="min-w-0">
      <ul className="min-w-0 space-y-1">
        {keyedDiffs.map(({ key, diff }) => (
          <li
            key={key}
            className="flex min-w-0 flex-wrap items-baseline gap-2 rounded border px-2.5 py-1 ms-mono text-[11px]"
            style={{
              backgroundColor: 'var(--ms-ground)',
              borderColor: 'var(--ms-border)',
            }}
          >
            <span
              className="shrink-0 font-semibold uppercase text-[10px]"
              style={{ color: KIND_COLOR[diff.kind] }}
            >
              {diff.kind}
            </span>
            <span className="min-w-0 break-all font-semibold" style={{ color: 'var(--ms-fg)' }}>
              {diff.path}
            </span>
            <span className="min-w-0 break-all" style={{ color: 'var(--ms-danger)' }}>
              {formatDiffValue(diff.before)}
            </span>
            <span aria-hidden="true" className="shrink-0" style={{ color: 'var(--ms-fg-muted)' }}>
              →
            </span>
            <span className="min-w-0 break-all" style={{ color: 'var(--ms-success)' }}>
              {formatDiffValue(diff.after)}
            </span>
          </li>
        ))}
      </ul>

      {isTruncated && (
        <FieldDiffTruncationNotice
          shownCount={boundedDiffs.length}
          totalCount={fieldDiffs.length}
          onShowMore={onShowMore}
        />
      )}
    </div>
  );
}
