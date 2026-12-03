import { ChevronLeft, ChevronRight } from 'lucide-react';

interface TablePaginationBarProps {
  page: number;
  totalPages: number;
  startRow: number;
  endRow: number;
  totalRows: number;
  disabled?: boolean;
  onPageChange: (nextPage: number) => void;
}

export function TablePaginationBar({
  page,
  totalPages,
  startRow,
  endRow,
  totalRows,
  disabled = false,
  onPageChange,
}: TablePaginationBarProps) {
  return (
    <div
      className="flex items-center justify-between border-t px-4 py-2 text-xs"
      style={{
        backgroundColor: 'var(--ms-surface-subtle)',
        borderColor: 'var(--ms-border)',
        color: 'var(--ms-fg-muted)',
      }}
    >
      <span className="ms-mono">
        Rows {startRow}–{endRow} of {totalRows}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1 || disabled}
          onClick={() => onPageChange(page - 1)}
          className="flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          style={{
            borderColor: 'var(--ms-border-strong)',
            backgroundColor: 'var(--ms-surface)',
            color: 'var(--ms-fg)',
          }}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Prev</span>
        </button>
        <span className="ms-mono text-[11px]">
          Page {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages || disabled}
          onClick={() => onPageChange(page + 1)}
          className="flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          style={{
            borderColor: 'var(--ms-border-strong)',
            backgroundColor: 'var(--ms-surface)',
            color: 'var(--ms-fg)',
          }}
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
