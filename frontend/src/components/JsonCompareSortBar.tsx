import { ArrowDownWideNarrow, ArrowUpNarrowWide, ListFilter } from 'lucide-react';
import type { SortDirection } from '../types/jsonCompare';

interface JsonCompareSortBarProps {
  arrayPaths: string[];
  arrayPath: string | null;
  compareKeys: string[];
  sortField: string;
  sortDirection: SortDirection;
  matchByKey: boolean;
  canApplySort: boolean;
  onArrayPathChange: (path: string | null) => void;
  onSortFieldChange: (field: string) => void;
  onSortDirectionChange: (dir: SortDirection) => void;
  onMatchByKeyChange: (match: boolean) => void;
  onApplySortToEditors: () => void;
}

export function JsonCompareSortBar({
  arrayPaths,
  arrayPath,
  compareKeys,
  sortField,
  sortDirection,
  matchByKey,
  canApplySort,
  onArrayPathChange,
  onSortFieldChange,
  onSortDirectionChange,
  onMatchByKeyChange,
  onApplySortToEditors,
}: JsonCompareSortBarProps) {
  const hasCompareKeys = compareKeys.length > 0;

  return (
    <div
      className="flex flex-wrap items-center gap-3 border-t pt-2.5"
      style={{ borderColor: 'var(--ms-border)' }}
    >
      {arrayPaths.length > 0 && (
        <div className="flex items-center gap-1.5">
          <label
            htmlFor="json-compare-array-path"
            className="text-xs font-medium whitespace-nowrap"
            style={{ color: 'var(--ms-fg-muted)' }}
          >
            Array Path
          </label>
          <select
            id="json-compare-array-path"
            value={arrayPath ?? ''}
            onChange={(e) => onArrayPathChange(e.target.value || null)}
            className="ms-mono rounded border px-2 py-1 text-xs"
            style={{
              backgroundColor: 'var(--ms-ground)',
              borderColor: 'var(--ms-border-strong)',
              color: 'var(--ms-fg)',
            }}
          >
            <option value="">Root object (direct)</option>
            {arrayPaths.map((path) => (
              <option key={path} value={path}>
                {path}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <label
          htmlFor="json-compare-key"
          className="text-xs font-medium whitespace-nowrap"
          style={{ color: 'var(--ms-fg-muted)' }}
        >
          Compare Key
        </label>
        <select
          id="json-compare-key"
          value={sortField}
          disabled={!hasCompareKeys}
          onChange={(e) => onSortFieldChange(e.target.value)}
          className="ms-mono min-w-[170px] rounded border px-2 py-1 text-xs disabled:opacity-50"
          style={{
            backgroundColor: 'var(--ms-ground)',
            borderColor: 'var(--ms-border-strong)',
            color: 'var(--ms-fg)',
          }}
        >
          <option value="">
            {hasCompareKeys ? 'None (original order)' : 'No array fields discovered'}
          </option>
          {compareKeys.map((key) => (
            <option key={key} value={key}>
              {key}
            </option>
          ))}
        </select>
      </div>

      <div
        role="group"
        aria-label="Sort direction"
        className="inline-flex items-center rounded border p-0.5"
        style={{
          backgroundColor: 'var(--ms-surface-subtle)',
          borderColor: 'var(--ms-border)',
        }}
      >
        <button
          type="button"
          aria-pressed={sortDirection === 'asc'}
          onClick={() => onSortDirectionChange('asc')}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors duration-150 cursor-pointer"
          style={{
            backgroundColor: sortDirection === 'asc' ? 'var(--ms-surface)' : 'transparent',
            color: sortDirection === 'asc' ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
          }}
        >
          <ArrowUpNarrowWide className="h-3 w-3" aria-hidden="true" />
          <span>ASC</span>
        </button>
        <button
          type="button"
          aria-pressed={sortDirection === 'desc'}
          onClick={() => onSortDirectionChange('desc')}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors duration-150 cursor-pointer"
          style={{
            backgroundColor: sortDirection === 'desc' ? 'var(--ms-surface)' : 'transparent',
            color: sortDirection === 'desc' ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
          }}
        >
          <ArrowDownWideNarrow className="h-3 w-3" aria-hidden="true" />
          <span>DESC</span>
        </button>
      </div>

      <label
        htmlFor="match-by-key"
        className="inline-flex items-center gap-2 rounded border px-2.5 py-1 text-xs font-medium cursor-pointer"
        style={{
          backgroundColor: 'var(--ms-surface-subtle)',
          borderColor: 'var(--ms-border)',
          color: 'var(--ms-fg)',
        }}
      >
        <input
          id="match-by-key"
          type="checkbox"
          checked={matchByKey}
          onChange={(e) => onMatchByKeyChange(e.target.checked)}
          className="h-3.5 w-3.5 cursor-pointer accent-[var(--ms-primary)]"
        />
        <span>Match records by key</span>
      </label>

      <button
        type="button"
        disabled={!canApplySort}
        onClick={onApplySortToEditors}
        className="ml-auto inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors duration-150 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
        style={{
          backgroundColor: 'var(--ms-primary-soft)',
          borderColor: 'var(--ms-primary)',
          color: 'var(--ms-primary)',
        }}
      >
        <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Apply Sort to Editors</span>
      </button>
    </div>
  );
}
