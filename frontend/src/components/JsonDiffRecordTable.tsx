import type { ComparedRecord, CompareFilterMode } from '../types/jsonCompare';
import { JsonDiffRecordRow } from './JsonDiffRecordRow';
import { TablePaginationBar } from './TablePaginationBar';

interface JsonDiffRecordTableProps {
  records: ComparedRecord[];
  filterMode: CompareFilterMode;
  page: number;
  totalPages: number;
  startRow: number;
  endRow: number;
  totalRows: number;
  onPageChange: (nextPage: number) => void;
}

function emptyFilterMessage(filterMode: CompareFilterMode): string {
  if (filterMode === 'changes') return 'No changed, added, or removed records match this filter.';
  if (filterMode === 'identical') return 'No identical records match this filter.';
  return 'No records to display.';
}

function keyComparedRecords(records: ComparedRecord[]) {
  const seen = new Map<string, number>();
  return records.map((record) => {
    const base = `${record.status}::${record.key}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return {
      rowKey: count === 0 ? base : `${base}::occ-${count}`,
      record,
    };
  });
}

export function JsonDiffRecordTable({
  records,
  filterMode,
  page,
  totalPages,
  startRow,
  endRow,
  totalRows,
  onPageChange,
}: JsonDiffRecordTableProps) {
  if (totalRows === 0) {
    return (
      <div className="px-4 py-8 text-center text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
        {emptyFilterMessage(filterMode)}
      </div>
    );
  }

  const keyedRecords = keyComparedRecords(records);

  return (
    <div className="min-w-0">
      <div className="max-h-[540px] overflow-auto">
        <table aria-label="Record Diff Table" className="w-full border-collapse text-left text-xs">
          <thead
            className="sticky top-0 z-10"
            style={{ backgroundColor: 'var(--ms-surface-subtle)' }}
          >
            <tr
              className="border-b text-[11px] uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--ms-surface-subtle)',
                borderColor: 'var(--ms-border)',
                color: 'var(--ms-fg-muted)',
              }}
            >
              <th scope="col" className="whitespace-nowrap px-4 py-2 font-semibold">
                Compare Key
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-2 font-semibold">
                Status
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-2 font-semibold">
                Field Changes (Before → After)
              </th>
            </tr>
          </thead>
          <tbody>
            {keyedRecords.map(({ rowKey, record }) => (
              <JsonDiffRecordRow key={rowKey} record={record} />
            ))}
          </tbody>
        </table>
      </div>

      <TablePaginationBar
        page={page}
        totalPages={totalPages}
        startRow={startRow}
        endRow={endRow}
        totalRows={totalRows}
        onPageChange={onPageChange}
      />
    </div>
  );
}
