import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Sparkles,
} from 'lucide-react';
import type {
  MergeAction,
  MergedRegion,
  MergeFillRules,
} from '../types/domain';
import { countUnconfirmedMerges, resolveMergeAction } from '../utils/tableCleanup';

interface MergeConfirmationBannerProps {
  mergedRegions: MergedRegion[];
  mergeRules: MergeFillRules;
  onChange: (next: MergeFillRules) => void;
  suggestedProfileName?: string | null;
  suggestedMergeRules?: MergeFillRules | null;
  onConfirmSuggested?: () => void;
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

export function MergeConfirmationBanner({
  mergedRegions,
  mergeRules,
  onChange,
  suggestedProfileName,
  suggestedMergeRules,
  onConfirmSuggested,
}: MergeConfirmationBannerProps) {
  const [expanded, setExpanded] = useState(false);

  if (mergedRegions.length === 0) {
    return null;
  }

  const unconfirmed = countUnconfirmedMerges(mergedRegions, mergeRules);
  const verticalRegions = mergedRegions.filter((r) => r.direction !== 'horizontal');
  const horizontalRegions = mergedRegions.filter((r) => r.direction === 'horizontal');
  const isAllConfirmed = unconfirmed.total === 0;

  // Unique column headers that have merged regions
  const mergedColumns = Array.from(
    new Set(
      mergedRegions
        .map((r) => r.column_header)
        .filter((h): h is string => Boolean(h)),
    ),
  );

  const setDefaultVertical = (action: 'fill' | 'keep_blank') => {
    onChange({
      ...mergeRules,
      default_vertical: action,
    });
  };

  const setDefaultHorizontal = (action: 'fill' | 'keep_blank' | 'ignore_row') => {
    onChange({
      ...mergeRules,
      default_horizontal: action,
    });
  };

  const setColumnOverride = (column: string, action: 'fill' | 'keep_blank' | 'ignore_row' | 'inherit') => {
    const nextOverrides = { ...mergeRules.column_overrides };
    if (action === 'inherit') {
      delete nextOverrides[column];
    } else {
      nextOverrides[column] = action;
    }
    onChange({
      ...mergeRules,
      column_overrides: nextOverrides,
    });
  };

  const setRegionOverride = (regionId: string, action: 'fill' | 'keep_blank' | 'ignore_row' | 'inherit') => {
    const nextOverrides = { ...mergeRules.region_overrides };
    if (action === 'inherit') {
      delete nextOverrides[regionId];
    } else {
      nextOverrides[regionId] = action;
    }
    onChange({
      ...mergeRules,
      region_overrides: nextOverrides,
    });
  };

  return (
    <div
      data-testid="merge-confirmation-banner"
      className="border-b px-4 py-2.5 transition-colors duration-150"
      style={{
        backgroundColor: isAllConfirmed ? 'var(--ms-success-soft)' : 'var(--ms-warning-soft)',
        borderColor: isAllConfirmed ? 'var(--ms-success)' : 'var(--ms-warning)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isAllConfirmed ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--ms-success)' }} aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: 'var(--ms-warning)' }} aria-hidden="true" />
          )}
          <div className="text-xs leading-snug" style={{ color: 'var(--ms-fg)' }}>
            {isAllConfirmed ? (
              <span>
                <strong className="font-semibold">Merge Fill Rules confirmed</strong> for{' '}
                <span className="ms-mono font-medium">{mergedRegions.length}</span> merged region
                {mergedRegions.length === 1 ? '' : 's'} below the header row.
              </span>
            ) : (
              <span>
                <strong className="font-semibold">
                  {unconfirmed.total} unconfirmed merged region{unconfirmed.total === 1 ? '' : 's'}
                </strong>{' '}
                detected below the header row
                {unconfirmed.vertical > 0 && unconfirmed.horizontal > 0
                  ? ` (${unconfirmed.vertical} vertical, ${unconfirmed.horizontal} horizontal)`
                  : unconfirmed.vertical > 0
                    ? ` (${unconfirmed.vertical} vertical)`
                    : ` (${unconfirmed.horizontal} horizontal)`}
                . Confirm how merged cells should be treated before advancing.
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!isAllConfirmed && suggestedProfileName && suggestedMergeRules && onConfirmSuggested && (
            <button
              type="button"
              onClick={onConfirmSuggested}
              className="flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: 'var(--ms-primary)',
                borderColor: 'var(--ms-primary)',
                color: 'var(--ms-primary-fg)',
              }}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Confirm from &ldquo;{suggestedProfileName}&rdquo;</span>
            </button>
          )}

          {verticalRegions.length > 0 && (
            <div
              className="inline-flex items-center overflow-hidden rounded border text-[11px]"
              style={{
                borderColor: 'var(--ms-border-strong)',
                backgroundColor: 'var(--ms-surface)',
              }}
              role="group"
              aria-label="Vertical merged cells policy"
            >
              <span
                className="flex items-center gap-1 border-r px-2 py-1 font-medium"
                style={{
                  borderColor: 'var(--ms-border)',
                  backgroundColor: 'var(--ms-surface-subtle)',
                  color: 'var(--ms-fg-muted)',
                }}
              >
                <ArrowDown className="h-3 w-3" aria-hidden="true" />
                Vertical ({verticalRegions.length})
              </span>
              <button
                type="button"
                onClick={() => setDefaultVertical('fill')}
                aria-pressed={mergeRules.default_vertical === 'fill'}
                className="px-2 py-1 font-medium transition-colors duration-150 cursor-pointer"
                style={{
                  backgroundColor:
                    mergeRules.default_vertical === 'fill' ? 'var(--ms-primary)' : 'transparent',
                  color:
                    mergeRules.default_vertical === 'fill' ? 'var(--ms-primary-fg)' : 'var(--ms-fg)',
                }}
              >
                Fill down
              </button>
              <button
                type="button"
                onClick={() => setDefaultVertical('keep_blank')}
                aria-pressed={mergeRules.default_vertical === 'keep_blank'}
                className="border-l px-2 py-1 font-medium transition-colors duration-150 cursor-pointer"
                style={{
                  borderColor: 'var(--ms-border)',
                  backgroundColor:
                    mergeRules.default_vertical === 'keep_blank' ? 'var(--ms-primary)' : 'transparent',
                  color:
                    mergeRules.default_vertical === 'keep_blank' ? 'var(--ms-primary-fg)' : 'var(--ms-fg)',
                }}
              >
                Keep blank
              </button>
            </div>
          )}

          {horizontalRegions.length > 0 && (
            <div
              className="inline-flex items-center overflow-hidden rounded border text-[11px]"
              style={{
                borderColor: 'var(--ms-border-strong)',
                backgroundColor: 'var(--ms-surface)',
              }}
              role="group"
              aria-label="Horizontal merged cells policy"
            >
              <span
                className="flex items-center gap-1 border-r px-2 py-1 font-medium"
                style={{
                  borderColor: 'var(--ms-border)',
                  backgroundColor: 'var(--ms-surface-subtle)',
                  color: 'var(--ms-fg-muted)',
                }}
              >
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                Horizontal ({horizontalRegions.length})
              </span>
              <button
                type="button"
                onClick={() => setDefaultHorizontal('ignore_row')}
                aria-pressed={mergeRules.default_horizontal === 'ignore_row'}
                className="px-2 py-1 font-medium transition-colors duration-150 cursor-pointer"
                style={{
                  backgroundColor:
                    mergeRules.default_horizontal === 'ignore_row' ? 'var(--ms-primary)' : 'transparent',
                  color:
                    mergeRules.default_horizontal === 'ignore_row' ? 'var(--ms-primary-fg)' : 'var(--ms-fg)',
                }}
              >
                Ignore row
              </button>
              <button
                type="button"
                onClick={() => setDefaultHorizontal('fill')}
                aria-pressed={mergeRules.default_horizontal === 'fill'}
                className="border-l px-2 py-1 font-medium transition-colors duration-150 cursor-pointer"
                style={{
                  borderColor: 'var(--ms-border)',
                  backgroundColor:
                    mergeRules.default_horizontal === 'fill' ? 'var(--ms-primary)' : 'transparent',
                  color:
                    mergeRules.default_horizontal === 'fill' ? 'var(--ms-primary-fg)' : 'var(--ms-fg)',
                }}
              >
                Fill across
              </button>
              <button
                type="button"
                onClick={() => setDefaultHorizontal('keep_blank')}
                aria-pressed={mergeRules.default_horizontal === 'keep_blank'}
                className="border-l px-2 py-1 font-medium transition-colors duration-150 cursor-pointer"
                style={{
                  borderColor: 'var(--ms-border)',
                  backgroundColor:
                    mergeRules.default_horizontal === 'keep_blank' ? 'var(--ms-primary)' : 'transparent',
                  color:
                    mergeRules.default_horizontal === 'keep_blank' ? 'var(--ms-primary-fg)' : 'var(--ms-fg)',
                }}
              >
                Keep blank
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors duration-150 cursor-pointer"
            style={{
              borderColor: 'var(--ms-border-strong)',
              backgroundColor: 'var(--ms-surface)',
              color: 'var(--ms-fg)',
            }}
          >
            <Layers className="h-3 w-3" aria-hidden="true" />
            <span>Overrides</span>
            {expanded ? (
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div
          className="mt-2.5 grid gap-3 rounded border p-3 md:grid-cols-2"
          style={{
            backgroundColor: 'var(--ms-surface)',
            borderColor: 'var(--ms-border)',
          }}
        >
          {/* Per-column overrides */}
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
                  const current = mergeRules.column_overrides[col] ?? 'inherit';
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
                        onChange={(e) =>
                          setColumnOverride(
                            col,
                            e.target.value as 'fill' | 'keep_blank' | 'ignore_row' | 'inherit',
                          )
                        }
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

          {/* Per-region overrides */}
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
                const explicit = mergeRules.region_overrides[region.id] ?? 'inherit';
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
                      <span
                        className="text-[11px] uppercase"
                        style={{ color: 'var(--ms-fg-muted)' }}
                      >
                        {region.direction === 'horizontal' ? 'H' : 'V'}
                      </span>
                      <span className="ms-mono truncate text-[11px]" style={{ color: 'var(--ms-fg)' }}>
                        {region.anchor_value !== null && region.anchor_value !== undefined
                          ? `"${String(region.anchor_value)}"`
                          : '(empty)'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor:
                            effective === 'unconfirmed'
                              ? 'var(--ms-warning-soft)'
                              : effective === 'ignore_row'
                                ? 'var(--ms-danger-soft)'
                                : 'var(--ms-primary-soft)',
                          color:
                            effective === 'unconfirmed'
                              ? 'var(--ms-warning)'
                              : effective === 'ignore_row'
                                ? 'var(--ms-danger)'
                                : 'var(--ms-primary)',
                        }}
                      >
                        {effective === 'ignore_row' && (
                          <Ban className="mr-0.5 inline h-2.5 w-2.5" aria-hidden="true" />
                        )}
                        {actionLabel(effective)}
                      </span>
                      <select
                        aria-label={`Override merge region ${region.id}`}
                        value={explicit}
                        onChange={(e) =>
                          setRegionOverride(
                            region.id,
                            e.target.value as 'fill' | 'keep_blank' | 'ignore_row' | 'inherit',
                          )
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
      )}
    </div>
  );
}
