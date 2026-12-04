import type { CompareFilterMode, ComparedRecord } from '../types/jsonCompare';
import { JsonDiffRecordRow } from './JsonDiffRecordRow';

interface JsonDiffResultsPaneProps {
  records: ComparedRecord[];
  filterMode: CompareFilterMode;
}

function emptyFilterMessage(filterMode: CompareFilterMode): string {
  if (filterMode === 'changes') return 'No changed, added, or removed records match this filter.';
  if (filterMode === 'identical') return 'No identical records match this filter.';
  return 'No records to display.';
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
          {records.map((record) => (
            <JsonDiffRecordRow key={record.key} record={record} />
          ))}
        </div>
      )}
    </section>
  );
}
