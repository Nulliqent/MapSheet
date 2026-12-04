import { Ban } from 'lucide-react';
import type { MergeAction, MergedRegion, MergeFillRules } from '../types/domain';
import { isUnsafePathSegment } from '../utils/jsonCompareSort';
import { getSafeOverrideAction, resolveMergeAction } from '../utils/tableCleanup';

export type MergeOverrideValue = 'fill' | 'keep_blank' | 'ignore_row' | 'inherit';

interface MergeOverridesPanelProps {
  mergedColumns: string[];
  mergedRegions: MergedRegion[];
  mergeRules: MergeFillRules;
  onSetColumnOverride: (column: string, action: MergeOverrideValue) => void;
  onSetRegionOverride: (regionId: string, action: MergeOverrideValue) => void;
}

function actionLabel(action: MergeAction): string {
  switch (action) {
    case 'fill':
      return 'Fill';
    case 'keep_blank':
      return 'Keep blank';
    case 'ignore_row':
      return 'Ignore row';
    default:
      return 'Unconfirmed';
  }
}

function actionBadgeStyle(action: MergeAction) {
  if (action === 'unconfirmed') {
    return { backgroundColor: 'var(--ms-warning-soft)', color: 'var(--ms-warning)' };
  }
  if (action === 'ignore_row') {
    return { backgroundColor: 'var(--ms-danger-soft)', color: 'var(--ms-danger)' };
  }
  return { backgroundColor: 'var(--ms-primary-soft)', color: 'var(--ms-primary)' };
}

export function MergeOverridesPanel({
  mergedColumns,
  mergedRegions,
  mergeRules,
  onSetColumnOverride,
  onSetRegionOverride,
}: MergeOverridesPanelProps) {
  return (
    <div
      className="mt-2.5 grid gap-3 rounded border p-3 md:grid-cols-2"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <div>
        <h3
          className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--ms-fg-muted)' }}
        >
          Per-Column Overrides ({mergedColumns.length})
        </h3>
        {mergedColumns.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
            No named columns contain merged cells.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {mergedColumns.map((col) => {
              const current = getSafeOverrideAction(mergeRules.column_overrides, col) ?? 'inherit';
              return (
                <li
                  key={col}
                  className="flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs"
                  style={{
                    borderColor: 'var(--ms-border)',
                    backgroundColor: 'var(--ms-ground)',
                  }}
                >
                  <span className="ms-mono truncate font-medium" style={{ color: 'var(--ms-fg)' }}>
                    {col}
                  </span>
                  <select
                    aria-label={`Merge fill rule for column ${col}`}
                    value={current}
                    onChange={(e) => onSetColumnOverride(col, e.target.value as MergeOverrideValue)}
                    className="rounded border px-2 py-0.5 text-[11px]"
                    style={{
                      backgroundColor: 'var(--ms-surface)',
                      borderColor: 'var(--ms-border-strong)',
                      color: 'var(--ms-fg)',
                    }}
                  >
                    <option value="inherit">Use table default</option>
                    <option value="fill">Fill with anchor value</option>
                    <option value="keep_blank">Keep blank</option>
                    <option value="ignore_row">Ignore rows</option>
                  </select>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div>
        <h3
          className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--ms-fg-muted)' }}
        >
          Per-Region Overrides ({mergedRegions.length})
        </h3>
        <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
          {mergedRegions.map((region) => {
            const effective = resolveMergeAction(region, mergeRules);
            const explicit = getSafeOverrideAction(mergeRules.region_overrides, region.id) ?? 'inherit';
            const isUnsafeRegion = isUnsafePathSegment(region.id);
            const anchorText =
              region.anchor_value !== null && region.anchor_value !== undefined
                ? `"${String(region.anchor_value)}"`
                : '(empty)';
            return (
              <li
                key={region.id}
                className="flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs"
                style={{
                  borderColor: 'var(--ms-border)',
                  backgroundColor: 'var(--ms-ground)',
                }}
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  <span
                    className="ms-mono rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: 'var(--ms-surface-subtle)',
                      color: 'var(--ms-fg)',
                    }}
                  >
                    {region.id}
                  </span>
                  <span className="text-[11px] uppercase" style={{ color: 'var(--ms-fg-muted)' }}>
                    {region.direction === 'horizontal' ? 'H' : 'V'}
                  </span>
                  <span className="ms-mono truncate text-[11px]" style={{ color: 'var(--ms-fg)' }}>
                    {anchorText}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                    style={actionBadgeStyle(effective)}
                  >
                    {effective === 'ignore_row' && (
                      <Ban className="mr-0.5 inline h-2.5 w-2.5" aria-hidden="true" />
                    )}
                    {actionLabel(effective)}
                  </span>
                  <select
                    aria-label={`Override merge region ${region.id}`}
                    value={explicit}
                    disabled={isUnsafeRegion}
                    onChange={(e) =>
                      onSetRegionOverride(region.id, e.target.value as MergeOverrideValue)
                    }
                    className="rounded border px-1.5 py-0.5 text-[11px]"
                    style={{
                      backgroundColor: 'var(--ms-surface)',
                      borderColor: 'var(--ms-border-strong)',
                      color: 'var(--ms-fg)',
                    }}
                  >
                    <option value="inherit">Default</option>
                    <option value="fill">Fill</option>
                    <option value="keep_blank">Keep blank</option>
                    <option value="ignore_row">Ignore row</option>
                  </select>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
