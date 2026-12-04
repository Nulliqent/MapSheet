import type { CellPopoverState } from '../hooks/useUploadTablesState';
import type { MergedRegion, SheetPreview } from '../types/domain';
import { columnLetter } from '../utils/tableCleanup';
import type { EvaluatedRow } from '../utils/tableCleanup';
import { RawGridRow } from './RawGridRow';

interface RawGridTableProps {
  preview: SheetPreview | null;
  visibleGridRows: EvaluatedRow[];
  maxColumns: number;
  hasFocusedTable: boolean;
  loadingPreview: boolean;
  cellPopover: CellPopoverState | null;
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

export function RawGridTable({
  preview,
  visibleGridRows,
  maxColumns,
  hasFocusedTable,
  loadingPreview,
  cellPopover,
  onHeaderRowChange,
  onToggleManualRow,
  onCellActivate,
}: RawGridTableProps) {
  if (!preview || visibleGridRows.length === 0) {
    return (
      <div className="p-6 text-center text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
        {loadingPreview
          ? 'Loading raw rows…'
          : preview && preview.raw_rows.length > 0
            ? 'All rows on this page are currently ignored.'
            : 'This worksheet has no rows.'}
      </div>
    );
  }

  const columnIndices = Array.from({ length: maxColumns }, (_, i) => i);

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
          <th className="w-28 border-r px-2.5 py-1.5" style={{ borderColor: 'var(--ms-border)' }}>
            Row
          </th>
          {columnIndices.map((colIdx) => {
            const letter = columnLetter(colIdx);
            return (
              <th
                key={letter}
                className="ms-mono min-w-28 whitespace-nowrap border-r last:border-r-0 px-2.5 py-1.5"
                style={{ borderColor: 'var(--ms-border)' }}
              >
                <span>{letter}</span>
                {preview.headers[colIdx] && (
                  <span className="ml-1.5 font-sans normal-case font-normal opacity-75">
                    {preview.headers[colIdx]}
                  </span>
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {visibleGridRows.map((row) => (
          <RawGridRow
            key={row.row_number}
            row={row}
            headerRow={preview.header_row}
            hasFocusedTable={hasFocusedTable}
            popoverColIdx={
              cellPopover && cellPopover.rowNumber === row.row_number ? cellPopover.colIdx : null
            }
            onHeaderRowChange={onHeaderRowChange}
            onToggleManualRow={onToggleManualRow}
            onCellActivate={onCellActivate}
          />
        ))}
      </tbody>
    </table>
  );
}
