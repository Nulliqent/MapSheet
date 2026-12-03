import { Table2 } from 'lucide-react';
import type { FocusedSheet } from '../hooks/useUploadTablesState';

interface SourceTablePanelHeaderProps {
  focused: FocusedSheet;
  totalDataRows: number | null;
  activeTab: 'grid' | 'ignored';
  ignoredCount: number;
  headerRowInput: string;
  onActiveTabChange: (tab: 'grid' | 'ignored') => void;
  onHeaderRowInputChange: (val: string) => void;
  onHeaderRowChange: (row: number) => void;
}

export function SourceTablePanelHeader({
  focused,
  totalDataRows,
  activeTab,
  ignoredCount,
  headerRowInput,
  onActiveTabChange,
  onHeaderRowInputChange,
  onHeaderRowChange,
}: SourceTablePanelHeaderProps) {
  const ignoredBadgeBg =
    activeTab === 'ignored'
      ? 'rgba(255,255,255,0.2)'
      : ignoredCount > 0
        ? 'var(--ms-warning-soft)'
        : 'var(--ms-surface-subtle)';
  const ignoredBadgeColor =
    activeTab === 'ignored'
      ? 'var(--ms-primary-fg)'
      : ignoredCount > 0
        ? 'var(--ms-warning)'
        : 'var(--ms-fg-muted)';

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
      style={{ backgroundColor: 'var(--ms-surface-subtle)', borderColor: 'var(--ms-border)' }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Table2 className="h-4 w-4 shrink-0" style={{ color: 'var(--ms-primary)' }} aria-hidden="true" />
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold" style={{ color: 'var(--ms-fg)' }}>
            {focused.sheet}
            <span className="ml-2 text-xs font-normal" style={{ color: 'var(--ms-fg-muted)' }}>
              ({focused.filename})
            </span>
          </h1>
          <p className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
            Click a row number to set header row, or click any data cell to ignore rows matching its value.
            {totalDataRows !== null && (
              <span className="ms-mono ml-2">
                {totalDataRows} data row{totalDataRows === 1 ? '' : 's'}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div
          className="inline-flex rounded border p-0.5 text-xs"
          style={{ backgroundColor: 'var(--ms-ground)', borderColor: 'var(--ms-border-strong)' }}
          role="tablist"
          aria-label="Source Table view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'grid'}
            onClick={() => onActiveTabChange('grid')}
            className="rounded px-2.5 py-1 font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: activeTab === 'grid' ? 'var(--ms-primary)' : 'transparent',
              color: activeTab === 'grid' ? 'var(--ms-primary-fg)' : 'var(--ms-fg-muted)',
            }}
          >
            Raw Grid
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ignored'}
            onClick={() => onActiveTabChange('ignored')}
            className="flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: activeTab === 'ignored' ? 'var(--ms-primary)' : 'transparent',
              color: activeTab === 'ignored' ? 'var(--ms-primary-fg)' : 'var(--ms-fg-muted)',
            }}
          >
            <span>Ignored Rows</span>
            <span
              className="ms-mono rounded px-1 py-0.2 text-[10px] font-semibold"
              style={{ backgroundColor: ignoredBadgeBg, color: ignoredBadgeColor }}
            >
              {ignoredCount}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="header-row-input" className="text-xs font-medium" style={{ color: 'var(--ms-fg-muted)' }}>
            Header Row
          </label>
          <input
            id="header-row-input"
            type="number"
            min={1}
            value={headerRowInput}
            onChange={(e) => {
              onHeaderRowInputChange(e.target.value);
              const parsed = Number.parseInt(e.target.value, 10);
              if (!Number.isNaN(parsed) && parsed >= 1) onHeaderRowChange(parsed);
            }}
            className="ms-mono w-20 rounded border px-2 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--ms-ground)',
              borderColor: 'var(--ms-border-strong)',
              color: 'var(--ms-fg)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
