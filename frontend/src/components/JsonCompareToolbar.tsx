import { ArrowLeftRight, GitCompare } from 'lucide-react';
import type { SortDirection } from '../types/jsonCompare';
import { JsonCompareSortBar } from './JsonCompareSortBar';

interface JsonCompareToolbarProps {
  arrayPaths: string[];
  arrayPath: string | null;
  compareKeys: string[];
  sortField: string;
  sortDirection: SortDirection;
  matchByKey: boolean;
  ignoreKeyOrder: boolean;
  canApplySort: boolean;
  onArrayPathChange: (path: string | null) => void;
  onSortFieldChange: (field: string) => void;
  onSortDirectionChange: (dir: SortDirection) => void;
  onMatchByKeyChange: (match: boolean) => void;
  onToggleIgnoreKeyOrder: (next: boolean) => void;
  onApplySortToEditors: () => void;
  onSwap: () => void;
}

export function JsonCompareToolbar({
  arrayPaths,
  arrayPath,
  compareKeys,
  sortField,
  sortDirection,
  matchByKey,
  ignoreKeyOrder,
  canApplySort,
  onArrayPathChange,
  onSortFieldChange,
  onSortDirectionChange,
  onMatchByKeyChange,
  onToggleIgnoreKeyOrder,
  onApplySortToEditors,
  onSwap,
}: JsonCompareToolbarProps) {
  return (
    <section
      aria-label="JSON Compare controls"
      className="flex flex-col gap-2.5 rounded-md border px-4 py-2.5"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-7 w-7 items-center justify-center rounded border"
            style={{
              backgroundColor: 'var(--ms-primary-soft)',
              borderColor: 'var(--ms-border)',
              color: 'var(--ms-primary)',
            }}
            aria-hidden="true"
          >
            <GitCompare className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold" style={{ color: 'var(--ms-fg)' }}>
              JSON Compare
            </h1>
            <p className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
              Client-side semantic comparison between Baseline JSON (A) and Comparison JSON (B). Inputs remain ephemeral in browser memory.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="ignore-key-order"
            className="inline-flex items-center gap-2 rounded border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--ms-surface-subtle)',
              borderColor: 'var(--ms-border)',
              color: 'var(--ms-fg)',
            }}
          >
            <input
              id="ignore-key-order"
              type="checkbox"
              checked={ignoreKeyOrder}
              onChange={(e) => onToggleIgnoreKeyOrder(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer accent-[var(--ms-primary)]"
            />
            <span>Ignore key order</span>
          </label>

          <button
            type="button"
            onClick={onSwap}
            className="inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: 'var(--ms-surface-subtle)',
              borderColor: 'var(--ms-border-strong)',
              color: 'var(--ms-fg)',
            }}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Swap A ↔ B</span>
          </button>
        </div>
      </div>

      <JsonCompareSortBar
        arrayPaths={arrayPaths}
        arrayPath={arrayPath}
        compareKeys={compareKeys}
        sortField={sortField}
        sortDirection={sortDirection}
        matchByKey={matchByKey}
        canApplySort={canApplySort}
        onArrayPathChange={onArrayPathChange}
        onSortFieldChange={onSortFieldChange}
        onSortDirectionChange={onSortDirectionChange}
        onMatchByKeyChange={onMatchByKeyChange}
        onApplySortToEditors={onApplySortToEditors}
      />
    </section>
  );
}
