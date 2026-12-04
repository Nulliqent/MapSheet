import { AlertCircle, CheckCircle2, EyeOff } from 'lucide-react';

interface PreviewSummaryCountersProps {
  totalRows: number;
  selectedTableCount: number;
  validRows: number;
  invalidRows: number;
  ignoredCount: number;
}

export function PreviewSummaryCounters({
  totalRows,
  selectedTableCount,
  validRows,
  invalidRows,
  ignoredCount,
}: PreviewSummaryCountersProps) {
  return (
    <>
      <div className="flex items-center gap-2 text-xs">
        <span className="font-semibold" style={{ color: 'var(--ms-fg)' }}>
          <span className="ms-mono">{totalRows}</span> Output Records
        </span>
        <span style={{ color: 'var(--ms-fg-muted)' }}>
          ({selectedTableCount} Source {selectedTableCount === 1 ? 'Table' : 'Tables'})
        </span>
      </div>

      <span
        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ms-mono"
        style={{ backgroundColor: 'var(--ms-success-soft)', color: 'var(--ms-success)' }}
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        {validRows} valid
      </span>

      <span
        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ms-mono"
        style={{
          backgroundColor: invalidRows > 0 ? 'var(--ms-danger-soft)' : 'var(--ms-surface-subtle)',
          color: invalidRows > 0 ? 'var(--ms-danger)' : 'var(--ms-fg-muted)',
        }}
      >
        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
        {invalidRows} invalid
      </span>

      <span
        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ms-mono"
        style={{
          backgroundColor: ignoredCount > 0 ? 'var(--ms-warning-soft)' : 'var(--ms-surface-subtle)',
          color: ignoredCount > 0 ? 'var(--ms-warning)' : 'var(--ms-fg-muted)',
        }}
      >
        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
        {ignoredCount} ignored
      </span>
    </>
  );
}
