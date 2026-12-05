import { ChevronLeft, ChevronRight, EyeOff, Table2 } from 'lucide-react';
import type { PreviewViewMode } from '../types/domain';

interface OutputPaneHeaderProps {
  viewMode: PreviewViewMode;
  ignoredCount: number;
  ignoredRowsLength: number;
  filteredTotal: number;
  startIndex: number;
  endIndex: number;
  page: number;
  totalPages: number;
  loading: boolean;
  onPrevPage: () => void;
  onNextPage: () => void;
}

function formatPaneSubtitle(
  viewMode: PreviewViewMode,
  ignoredCount: number,
  ignoredRowsLength: number,
  filteredTotal: number,
  startIndex: number,
  endIndex: number,
): string {
  if (viewMode === 'ignored') {
    if (ignoredCount > ignoredRowsLength) {
      return `Showing ${ignoredRowsLength} of ${ignoredCount} ignored rows`;
    }
    return `${ignoredCount} ignored ${ignoredCount === 1 ? 'row' : 'rows'}`;
  }
  return filteredTotal === 0 ? '0 records' : `Showing ${startIndex}–${endIndex} of ${filteredTotal}`;
}

export function OutputPaneHeader({
  viewMode,
  ignoredCount,
  ignoredRowsLength,
  filteredTotal,
  startIndex,
  endIndex,
  page,
  totalPages,
  loading,
  onPrevPage,
  onNextPage,
}: OutputPaneHeaderProps) {
  const isIgnoredView = viewMode === 'ignored';
  const heading = isIgnoredView ? 'Ignored Rows' : 'Output Records';
  const subtitle = formatPaneSubtitle(
    viewMode,
    ignoredCount,
    ignoredRowsLength,
    filteredTotal,
    startIndex,
    endIndex,
  );
  const prevDisabled = page <= 1 || loading;
  const nextDisabled = page >= totalPages || loading;

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 md:px-4"
      style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
    >
      <div className="flex items-center gap-2">
        {isIgnoredView ? (
          <EyeOff className="h-4 w-4" style={{ color: 'var(--ms-warning)' }} aria-hidden="true" />
        ) : (
          <Table2 className="h-4 w-4" style={{ color: 'var(--ms-primary)' }} aria-hidden="true" />
        )}
        <h2 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--ms-fg)' }}>
          {heading}
        </h2>
        <span className="ms-mono text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
          {subtitle}
        </span>
      </div>

      {!isIgnoredView && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous page"
            disabled={prevDisabled}
            onClick={onPrevPage}
            className="flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ borderColor: 'var(--ms-border)', backgroundColor: 'var(--ms-surface)', color: 'var(--ms-fg)' }}
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>
          <span className="ms-mono px-1.5 text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            aria-label="Next page"
            disabled={nextDisabled}
            onClick={onNextPage}
            className="flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ borderColor: 'var(--ms-border)', backgroundColor: 'var(--ms-surface)', color: 'var(--ms-fg)' }}
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
