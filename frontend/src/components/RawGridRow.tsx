import type { CSSProperties } from 'react';
import { EyeOff, RotateCcw } from 'lucide-react';
import type { IgnoredReasonType, MergedRegion } from '../types/domain';
import { columnLetter, formatCellValue } from '../utils/tableCleanup';
import type { EvaluatedCellMeta, EvaluatedRow } from '../utils/tableCleanup';

type CellActivateHandler = (
  cellEl: HTMLElement,
  rowNumber: number,
  colIdx: number,
  effectiveValue: unknown,
  region: MergedRegion | null,
) => void;

interface RawGridRowProps {
  row: EvaluatedRow;
  headerRow: number;
  hasFocusedTable: boolean;
  popoverColIdx: number | null;
  onHeaderRowChange: (rowNumber: number) => void;
  onToggleManualRow: (rowNumber: number) => void;
  onCellActivate: CellActivateHandler;
}

interface RowGutterCellProps {
  row: EvaluatedRow;
  isHeader: boolean;
  showRowActions: boolean;
  onHeaderRowChange: (rowNumber: number) => void;
  onToggleManualRow: (rowNumber: number) => void;
}

interface RawGridDataCellProps {
  rowNumber: number;
  colIdx: number;
  cellMeta: EvaluatedCellMeta;
  isHeader: boolean;
  isIgnored: boolean;
  isTarget: boolean;
  onCellActivate: CellActivateHandler;
}

function shortReasonLabel(reasonType: IgnoredReasonType): string {
  if (reasonType === 'column_rule') return 'Rule';
  if (reasonType === 'horizontal_merge') return 'Banner';
  if (reasonType === 'blank') return 'Blank';
  return 'Skip';
}

function getReasonBadgeMeta(reasonType: IgnoredReasonType, reasonLabel: string | null) {
  const isColumnRule = reasonType === 'column_rule';
  return {
    label: shortReasonLabel(reasonType),
    title: reasonLabel ?? 'Ignored',
    style: isColumnRule
      ? { backgroundColor: 'var(--ms-warning-soft)', color: 'var(--ms-warning)' }
      : { backgroundColor: 'var(--ms-surface-subtle)', color: 'var(--ms-fg-muted)' },
  };
}

function getManualToggleMeta(isManual: boolean, rowNumber: number) {
  if (isManual) {
    return {
      ariaLabel: `Restore row ${rowNumber}`,
      title: 'Restore manually ignored row',
      color: 'var(--ms-primary)',
    };
  }
  return {
    ariaLabel: `Ignore row ${rowNumber}`,
    title: 'Ignore this row',
    color: 'var(--ms-fg-muted)',
  };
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

function buildDataCellStyle(
  isHeader: boolean,
  isFilled: boolean,
  isUnconfirmed: boolean,
  isTarget: boolean,
  cellText: string,
): CSSProperties {
  return {
    borderColor: isUnconfirmed ? 'var(--ms-warning)' : 'var(--ms-border)',
    backgroundColor: cellBackground(isTarget, isUnconfirmed, isFilled),
    color: cellTextColor(cellText, isHeader, isFilled),
    fontWeight: isHeader ? 600 : 400,
    fontStyle: isFilled ? 'italic' : 'normal',
    outline: isTarget ? '1px solid var(--ms-primary)' : undefined,
  };
}

function rowBackground(isHeader: boolean, isIgnored: boolean): string {
  if (isHeader) return 'var(--ms-primary-soft)';
  if (isIgnored) return 'var(--ms-ground)';
  return 'transparent';
}

function rowOpacity(isAboveHeader: boolean, isIgnored: boolean): number {
  if (isAboveHeader) return 0.5;
  if (isIgnored) return 0.62;
  return 1;
}

function RowGutterCell({
  row,
  isHeader,
  showRowActions,
  onHeaderRowChange,
  onToggleManualRow,
}: RowGutterCellProps) {
  const isManual = row.is_manual_explicit;
  const toggleMeta = getManualToggleMeta(isManual, row.row_number);
  const reasonBadge = row.ignored && row.reason_type ? getReasonBadgeMeta(row.reason_type, row.reason_label) : null;
  const headerColor = isHeader ? 'var(--ms-primary)' : 'var(--ms-fg-muted)';

  return (
    <td className="border-r px-2 py-1" style={{ borderColor: 'var(--ms-border)' }}>
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => onHeaderRowChange(row.row_number)}
          aria-label={`Select row ${row.row_number} as header`}
          aria-pressed={isHeader}
          className="ms-mono flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium cursor-pointer"
          style={{ color: headerColor }}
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

        {showRowActions && (
          <div className="flex items-center gap-1">
            {reasonBadge && (
              <span
                title={reasonBadge.title}
                className="rounded px-1 py-0.5 text-[9px] font-semibold uppercase"
                style={reasonBadge.style}
              >
                {reasonBadge.label}
              </span>
            )}
            <button
              type="button"
              onClick={() => onToggleManualRow(row.row_number)}
              aria-label={toggleMeta.ariaLabel}
              title={toggleMeta.title}
              className="rounded p-1 transition-colors duration-150 cursor-pointer"
              style={{ color: toggleMeta.color }}
            >
              {isManual ? (
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3 w-3 opacity-60 hover:opacity-100" aria-hidden="true" />
              )}
            </button>
          </div>
        )}
      </div>
    </td>
  );
}

function RawGridDataCell({
  rowNumber,
  colIdx,
  cellMeta,
  isHeader,
  isIgnored,
  isTarget,
  onCellActivate,
}: RawGridDataCellProps) {
  const colCoord = columnLetter(colIdx);
  const cellText = formatCellValue(cellMeta.value);
  const isUnconfirmed = cellMeta.mergeAction === 'unconfirmed';
  const showMergeBadge = Boolean(cellMeta.mergeRegion && cellMeta.isMergeAnchor);
  const mergeBadgeBg = isUnconfirmed ? 'var(--ms-warning)' : 'var(--ms-primary)';
  const mergeBadgeDir = cellMeta.mergeRegion?.direction === 'horizontal' ? 'H' : 'V';
  const cellStyle = buildDataCellStyle(isHeader, cellMeta.filledByMerge, isUnconfirmed, isTarget, cellText);

  return (
    <td
      className={`ms-mono max-w-xs border-r last:border-r-0 p-0 text-xs transition-colors duration-150 ${
        isIgnored ? 'line-through' : ''
      }`}
      style={cellStyle}
      title={cellTitle(cellMeta, cellText)}
    >
      <button
        type="button"
        onClick={(e) => onCellActivate(e.currentTarget, rowNumber, colIdx, cellMeta.value, cellMeta.mergeRegion)}
        aria-label={`Row ${rowNumber} column ${colCoord}: ${cellText || 'empty'}`}
        className="flex w-full items-center justify-between gap-1.5 min-w-0 px-2.5 py-1.5 text-left cursor-pointer"
      >
        <span className="truncate">{cellText || '—'}</span>
        {showMergeBadge && (
          <span
            className="shrink-0 rounded px-1 text-[9px] font-semibold uppercase"
            style={{ backgroundColor: mergeBadgeBg, color: 'var(--ms-on-status)' }}
          >
            {mergeBadgeDir}
          </span>
        )}
      </button>
    </td>
  );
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
  const showRowActions = row.row_number > headerRow && hasFocusedTable;

  return (
    <tr
      data-header-row={isHeader ? 'true' : undefined}
      data-ignored-row={row.ignored ? 'true' : undefined}
      className="border-b last:border-b-0 transition-colors duration-150"
      style={{
        borderColor: 'var(--ms-border)',
        backgroundColor: rowBackground(isHeader, row.ignored),
        opacity: rowOpacity(isAboveHeader, row.ignored),
      }}
    >
      <RowGutterCell
        row={row}
        isHeader={isHeader}
        showRowActions={showRowActions}
        onHeaderRowChange={onHeaderRowChange}
        onToggleManualRow={onToggleManualRow}
      />

      {row.cells.map((cellMeta, colIdx) => (
        <RawGridDataCell
          key={`${row.row_number}-${columnLetter(colIdx)}`}
          rowNumber={row.row_number}
          colIdx={colIdx}
          cellMeta={cellMeta}
          isHeader={isHeader}
          isIgnored={row.ignored}
          isTarget={popoverColIdx === colIdx}
          onCellActivate={onCellActivate}
        />
      ))}
    </tr>
  );
}
