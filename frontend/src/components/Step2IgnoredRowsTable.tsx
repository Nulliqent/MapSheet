import { RotateCcw, X } from 'lucide-react';
import type { ColumnGarbageRule, IgnoredReasonType } from '../types/domain';
import type { EvaluatedRow } from '../utils/tableCleanup';

interface Step2IgnoredRowsTableProps {
  ignoredRows: EvaluatedRow[];
  headers: string[];
  onRestoreManualRow: (rowNumber: number) => void;
  onRemoveColumnRule: (rule: ColumnGarbageRule) => void;
}

function columnLetter(index: number): string {
  let n = index + 1;
  let label = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    label = String.fromCharCode(65 + rem) + label;
    n = Math.floor((n - 1) / 26);
  }
  return label;
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

function badgeStyle(reasonType: IgnoredReasonType | null): { backgroundColor: string; color: string } {
  if (reasonType === 'column_rule') {
    return { backgroundColor: 'var(--ms-warning-soft)', color: 'var(--ms-warning)' };
  }
  if (reasonType === 'horizontal_merge') {
    return { backgroundColor: 'var(--ms-danger-soft)', color: 'var(--ms-danger)' };
  }
  return { backgroundColor: 'var(--ms-surface-subtle)', color: 'var(--ms-fg-muted)' };
}

function summarizeRowCells(row: EvaluatedRow, headers: string[]): string {
  const parts: string[] = [];
  for (let idx = 0; idx < row.cells.length; idx += 1) {
    const val = formatCellValue(row.cells[idx].value);
    if (!val) continue;
    const col = headers[idx] ?? columnLetter(idx);
    parts.push(`${col}: ${val}`);
  }
  return parts.join(' · ') || '(blank row)';
}

export function Step2IgnoredRowsTable({
  ignoredRows,
  headers,
  onRestoreManualRow,
  onRemoveColumnRule,
}: Step2IgnoredRowsTableProps) {
  if (ignoredRows.length === 0) {
    return (
      <div className="p-8 text-center text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
        No rows are ignored on this page. Toggle a row number, enter a row range, or click a cell in
        Raw Grid to ignore garbage values.
      </div>
    );
  }

  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr
          className="border-b text-[11px] font-semibold uppercase tracking-wider"
          style={{
            backgroundColor: 'var(--ms-surface-subtle)',
            borderColor: 'var(--ms-border)',
            color: 'var(--ms-fg-muted)',
          }}
        >
          <th className="w-20 border-r px-3 py-1.5" style={{ borderColor: 'var(--ms-border)' }}>
            Row
          </th>
          <th className="w-56 border-r px-3 py-1.5" style={{ borderColor: 'var(--ms-border)' }}>
            Reason
          </th>
          <th className="border-r px-3 py-1.5" style={{ borderColor: 'var(--ms-border)' }}>
            Raw Row Values
          </th>
          <th className="w-32 px-3 py-1.5 text-right">Action</th>
        </tr>
      </thead>
      <tbody>
        {ignoredRows.map((row) => {
          const rawSummary = summarizeRowCells(row, headers);
          const matchedRule = row.matched_rule;

          return (
            <tr
              key={row.row_number}
              className="border-b last:border-b-0"
              style={{ borderColor: 'var(--ms-border)' }}
            >
              <td
                className="ms-mono border-r px-3 py-2 text-xs font-medium"
                style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg)' }}
              >
                #{row.row_number}
              </td>
              <td
                className="border-r px-3 py-2 text-xs"
                style={{ borderColor: 'var(--ms-border)' }}
              >
                <span
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium"
                  style={badgeStyle(row.reason_type)}
                >
                  {row.reason_label}
                </span>
              </td>
              <td
                className="ms-mono max-w-xl truncate border-r px-3 py-2 text-xs"
                style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
                title={rawSummary}
              >
                {rawSummary}
              </td>
              <td className="px-3 py-2 text-right">
                {row.reason_type === 'manual' && row.is_manual_explicit && (
                  <button
                    type="button"
                    onClick={() => onRestoreManualRow(row.row_number)}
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
                {row.reason_type === 'column_rule' && matchedRule && (
                  <button
                    type="button"
                    onClick={() => onRemoveColumnRule(matchedRule)}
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
                {row.reason_type === 'manual' && !row.is_manual_explicit && (
                  <span className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                    Via range
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
