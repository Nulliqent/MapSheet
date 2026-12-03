import { RotateCcw, X } from 'lucide-react';
import type { IgnoredReasonType, IgnoredRowInfo } from '../types/domain';

interface Step4IgnoredRowsTableProps {
  ignoredRows: IgnoredRowInfo[];
  canRestoreManualRow: (item: IgnoredRowInfo) => boolean;
  onRestoreManualRow?: (item: IgnoredRowInfo) => void;
  onRemoveColumnRule?: (item: IgnoredRowInfo) => void;
}

function badgeStyle(reasonType: IgnoredReasonType): { backgroundColor: string; color: string } {
  if (reasonType === 'column_rule') {
    return { backgroundColor: 'var(--ms-warning-soft)', color: 'var(--ms-warning)' };
  }
  if (reasonType === 'horizontal_merge') {
    return { backgroundColor: 'var(--ms-danger-soft)', color: 'var(--ms-danger)' };
  }
  return { backgroundColor: 'var(--ms-surface-subtle)', color: 'var(--ms-fg-muted)' };
}

function summarizeRawValues(rawValues: Record<string, unknown>): string {
  const summary = Object.entries(rawValues)
    .filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== '')
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(' · ');
  return summary || '(blank row)';
}

export function Step4IgnoredRowsTable({
  ignoredRows,
  canRestoreManualRow,
  onRestoreManualRow,
  onRemoveColumnRule,
}: Step4IgnoredRowsTableProps) {
  if (ignoredRows.length === 0) {
    return (
      <div
        className="flex h-40 items-center justify-center text-xs"
        style={{ color: 'var(--ms-fg-muted)' }}
      >
        No rows were ignored across the selected Source Tables.
      </div>
    );
  }

  return (
    <table className="w-full border-collapse text-left text-xs">
      <thead className="sticky top-0 z-10">
        <tr
          style={{
            backgroundColor: 'var(--ms-surface-subtle)',
            borderBottom: '1px solid var(--ms-border)',
          }}
        >
          <th
            className="whitespace-nowrap border-r px-3 py-2 font-semibold"
            style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
          >
            Source
          </th>
          <th
            className="whitespace-nowrap border-r px-3 py-2 font-semibold"
            style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
          >
            Reason
          </th>
          <th
            className="whitespace-nowrap border-r px-3 py-2 font-semibold"
            style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
          >
            Raw Values
          </th>
          <th
            className="whitespace-nowrap px-3 py-2 text-right font-semibold"
            style={{ color: 'var(--ms-fg-muted)' }}
          >
            Action
          </th>
        </tr>
      </thead>
      <tbody>
        {ignoredRows.map((item) => {
          const isExplicitManual = item.reason_type === 'manual' && canRestoreManualRow(item);
          const rawSummary = summarizeRawValues(item.raw_values);
          const sourceLabel = `${item.source_file} · ${item.sheet} #${item.row_number}`;

          return (
            <tr
              key={`${item.table_id}-${item.row_number}`}
              className="border-b"
              style={{
                borderColor: 'var(--ms-border)',
                backgroundColor: 'var(--ms-surface)',
              }}
            >
              <td
                className="ms-mono whitespace-nowrap border-r px-3 py-2"
                style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
                title={sourceLabel}
              >
                {sourceLabel}
              </td>
              <td
                className="whitespace-nowrap border-r px-3 py-2"
                style={{ borderColor: 'var(--ms-border)' }}
              >
                <span
                  className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium"
                  style={badgeStyle(item.reason_type)}
                >
                  {item.reason_label}
                </span>
              </td>
              <td
                className="ms-mono max-w-md truncate border-r px-3 py-2"
                style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg)' }}
                title={rawSummary}
              >
                {rawSummary}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right">
                {isExplicitManual && onRestoreManualRow && (
                  <button
                    type="button"
                    onClick={() => onRestoreManualRow(item)}
                    className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer"
                    style={{
                      borderColor: 'var(--ms-border-strong)',
                      backgroundColor: 'var(--ms-surface-subtle)',
                      color: 'var(--ms-fg)',
                    }}
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Restore row</span>
                  </button>
                )}
                {item.reason_type === 'manual' && !isExplicitManual && (
                  <span className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                    Via range
                  </span>
                )}
                {item.reason_type === 'column_rule' && onRemoveColumnRule && (
                  <button
                    type="button"
                    onClick={() => onRemoveColumnRule(item)}
                    className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer"
                    style={{
                      borderColor: 'var(--ms-warning)',
                      backgroundColor: 'var(--ms-warning-soft)',
                      color: 'var(--ms-warning)',
                    }}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span>Remove rule</span>
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
