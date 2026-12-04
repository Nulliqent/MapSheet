import { AlertTriangle, CheckCircle2 } from 'lucide-react';

interface SummaryCountPillProps {
  count: number;
  label: string;
  active: boolean;
  activeBg: string;
  activeFg: string;
}

export function SummaryCountPill({
  count,
  label,
  active,
  activeBg,
  activeFg,
}: SummaryCountPillProps) {
  return (
    <span
      className="ms-mono rounded px-2 py-0.5 text-xs font-medium"
      style={{
        backgroundColor: active ? activeBg : 'var(--ms-surface-subtle)',
        color: active ? activeFg : 'var(--ms-fg-muted)',
      }}
    >
      {count} {label}
    </span>
  );
}

export function ComparisonVerdictBadge({
  isIdentical,
  totalDiffRecords,
}: {
  isIdentical: boolean;
  totalDiffRecords: number;
}) {
  if (isIdentical) {
    return (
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
    );
  }
  return (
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
  );
}

export function KeyWarningBadge({
  count,
  noun,
}: {
  count: number;
  noun: string;
}) {
  if (count <= 0) return null;
  return (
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
        {count} {noun}{count === 1 ? '' : 's'}
      </span>
    </span>
  );
}
