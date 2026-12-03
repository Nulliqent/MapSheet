import { EyeOff, RotateCcw } from 'lucide-react';
import type { IgnoredReasonType, MergedRegion } from '../types/domain';
import { columnLetter, formatCellValue } from '../utils/tableCleanup';
import type { EvaluatedCellMeta, EvaluatedRow } from '../utils/tableCleanup';

interface RawGridRowProps {
  row: EvaluatedRow;
  headerRow: number;
  hasFocusedTable: boolean;
  popoverColIdx: number | null;
  onHeaderRowChange: (rowNumber: number) => void;
  onToggleManualRow: (rowNumber: number) => void;
  onCellActivate: (
    cellEl: HTMLElement,
    rowNumber: number,
    colIdx: number,
    effectiveValue: unknown,
    region: MergedRegion | null,
  ) => void;
}

function shortReasonLabel(reasonType: IgnoredReasonType): string {
  if (reasonType === 'column_rule') return 'Rule';
  if (reasonType === 'horizontal_merge') return 'Banner';
  if (reasonType === 'blank') return 'Blank';
  return 'Skip';
}

function cellBackground(isTarget: boolean, isUnconfirmed: boolean, isFilled: boolean) {
  if (isTarget || isFilled) return 'var(--ms-primary-soft)';
  if (isUnconfirmed) return 'var(--ms-warning-soft)';
  return undefined;
}

function cellTextColor(cellText: string, isHeader: boolean, isFilled: boolean): string {
  if (!cellText) return 'var(--ms-fg-muted)';
  return isHeader || isFilled ? 'var(--ms-primary)' : 'var(--ms-fg)';
}

function cellTitle(cellMeta: EvaluatedCellMeta, cellText: string): string {
  if (!cellMeta.mergeRegion) return cellText;
  return `${cellText || '(empty)'} · Merged ${cellMeta.mergeRegion.id} (${cellMeta.mergeAction})`;
}

export function RawGridRow({
  row,
  headerRow,
  hasFocusedTable,
  popoverColIdx,
  onHeaderRowChange,
  onToggleManualRow,
  onCellActivate,
}: RawGridRowProps) {
  const isHeader = row.row_number === headerRow;
  const isAboveHeader = row.row_number < headerRow;
  const isDataRow = row.row_number > headerRow;
  const rowBg = isHeader ? 'var(--ms-primary-soft)' : row.ignored ? 'var(--ms-ground)' : 'transparent';

  return (
    <tr
      data-header-row={isHeader ? 'true' : undefined}
      data-ignored-row={row.ignored ? 'true' : undefined}
      className="border-b last:border-b-0 transition-colors duration-150"
      style={{
        borderColor: 'var(--ms-border)',
        backgroundColor: rowBg,
        opacity: isAboveHeader ? 0.5 : row.ignored ? 0.62 : 1,
      }}
    >
      <td className="border-r px-2 py-1" style={{ borderColor: 'var(--ms-border)' }}>
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => onHeaderRowChange(row.row_number)}
            aria-label={`Select row ${row.row_number} as header`}
            aria-pressed={isHeader}
            className="ms-mono flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium cursor-pointer"
            style={{ color: isHeader ? 'var(--ms-primary)' : 'var(--ms-fg-muted)' }}
          >
            <span>{row.row_number}</span>
            {isHeader && (
              <span
                className="rounded px-1 text-[10px] font-bold uppercase"
                style={{ backgroundColor: 'var(--ms-primary)', color: 'var(--ms-primary-fg)' }}
              >
                HDR
              </span>
            )}
          </button>

          {isDataRow && hasFocusedTable && (
            <div className="flex items-center gap-1">
              {row.ignored && row.reason_type && (
                <span
                  title={row.reason_label ?? 'Ignored'}
                  className="rounded px-1 py-0.5 text-[9px] font-semibold uppercase"
                  style={{
                    backgroundColor:
                      row.reason_type === 'column_rule'
                        ? 'var(--ms-warning-soft)'
                        : 'var(--ms-surface-subtle)',
                    color:
                      row.reason_type === 'column_rule' ? 'var(--ms-warning)' : 'var(--ms-fg-muted)',
                  }}
                >
                  {shortReasonLabel(row.reason_type)}
                </span>
              )}
              <button
                type="button"
                onClick={() => onToggleManualRow(row.row_number)}
                aria-label={
                  row.is_manual_explicit ? `Restore row ${row.row_number}` : `Ignore row ${row.row_number}`
                }
                title={row.is_manual_explicit ? 'Restore manually ignored row' : 'Ignore this row'}
                className="rounded p-1 transition-colors duration-150 cursor-pointer"
                style={{ color: row.is_manual_explicit ? 'var(--ms-primary)' : 'var(--ms-fg-muted)' }}
              >
                {row.is_manual_explicit ? (
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-3 w-3 opacity-60 hover:opacity-100" aria-hidden="true" />
                )}
              </button>
            </div>
          )}
        </div>
      </td>

      {row.cells.map((cellMeta, colIdx) => {
        const colCoord = columnLetter(colIdx);
        const cellText = formatCellValue(cellMeta.value);
        const isUnconfirmed = cellMeta.mergeAction === 'unconfirmed';
        const isFilled = cellMeta.filledByMerge;
        const isTarget = popoverColIdx === colIdx;

        return (
          <td
            key={`${row.row_number}-${colCoord}`}
            className={`ms-mono max-w-xs border-r last:border-r-0 p-0 text-xs transition-colors duration-150 ${
              row.ignored ? 'line-through' : ''
            }`}
            style={{
              borderColor: isUnconfirmed ? 'var(--ms-warning)' : 'var(--ms-border)',
              backgroundColor: cellBackground(isTarget, isUnconfirmed, isFilled),
              color: cellTextColor(cellText, isHeader, isFilled),
              fontWeight: isHeader ? 600 : 400,
              fontStyle: isFilled ? 'italic' : 'normal',
              outline: isTarget ? '1px solid var(--ms-primary)' : undefined,
            }}
            title={cellTitle(cellMeta, cellText)}
          >
            <button
              type="button"
              onClick={(e) =>
                onCellActivate(e.currentTarget, row.row_number, colIdx, cellMeta.value, cellMeta.mergeRegion)
              }
              aria-label={`Row ${row.row_number} column ${colCoord}: ${cellText || 'empty'}`}
              className="flex w-full items-center justify-between gap-1.5 min-w-0 px-2.5 py-1.5 text-left cursor-pointer"
            >
              <span className="truncate">{cellText || '—'}</span>
              {cellMeta.mergeRegion && cellMeta.isMergeAnchor && (
                <span
                  className="shrink-0 rounded px-1 text-[9px] font-semibold uppercase"
                  style={{
                    backgroundColor: isUnconfirmed ? 'var(--ms-warning)' : 'var(--ms-primary)',
                    color: 'var(--ms-on-status)',
                  }}
                >
                  {cellMeta.mergeRegion.direction === 'horizontal' ? 'H' : 'V'}
                </span>
              )}
            </button>
          </td>
        );
      })}
    </tr>
  );
}
