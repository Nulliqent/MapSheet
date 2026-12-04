import { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { MergedRegion, MergeFillRules } from '../types/domain';
import { isUnsafePathSegment } from '../utils/jsonCompareSort';
import {
  countUnconfirmedMerges,
  getMergedColumnHeaders,
  updateMergeOverrides,
} from '../utils/tableCleanup';
import { MergeOverridesPanel } from './MergeOverridesPanel';
import type { MergeOverrideValue } from './MergeOverridesPanel';
import { MergePolicyControls } from './MergePolicyControls';

interface MergeConfirmationBannerProps {
  mergedRegions: MergedRegion[];
  mergeRules: MergeFillRules;
  onChange: (next: MergeFillRules) => void;
  suggestedProfileName?: string | null;
  suggestedMergeRules?: MergeFillRules | null;
  onConfirmSuggested?: () => void;
}

function formatDirectionSummary(vertical: number, horizontal: number): string {
  if (vertical > 0 && horizontal > 0) {
    return ` (${vertical} vertical, ${horizontal} horizontal)`;
  }
  if (vertical > 0) {
    return ` (${vertical} vertical)`;
  }
  return ` (${horizontal} horizontal)`;
}

interface MergeBannerStatusTextProps {
  isAllConfirmed: boolean;
  totalRegions: number;
  unconfirmedTotal: number;
  unconfirmedVertical: number;
  unconfirmedHorizontal: number;
}

function MergeBannerStatusText({
  isAllConfirmed,
  totalRegions,
  unconfirmedTotal,
  unconfirmedVertical,
  unconfirmedHorizontal,
}: MergeBannerStatusTextProps) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      {isAllConfirmed ? (
        <CheckCircle2
          className="h-4 w-4 shrink-0"
          style={{ color: 'var(--ms-success)' }}
          aria-hidden="true"
        />
      ) : (
        <AlertTriangle
          className="h-4 w-4 shrink-0"
          style={{ color: 'var(--ms-warning)' }}
          aria-hidden="true"
        />
      )}
      <div className="text-xs leading-snug" style={{ color: 'var(--ms-fg)' }}>
        {isAllConfirmed ? (
          <span>
            <strong className="font-semibold">Merge Fill Rules confirmed</strong> for{' '}
            <span className="ms-mono font-medium">{totalRegions}</span> merged region
            {totalRegions === 1 ? '' : 's'} below the header row.
          </span>
        ) : (
          <span>
            <strong className="font-semibold">
              {unconfirmedTotal} unconfirmed merged region{unconfirmedTotal === 1 ? '' : 's'}
            </strong>{' '}
            detected below the header row
            {formatDirectionSummary(unconfirmedVertical, unconfirmedHorizontal)}. Confirm how merged
            cells should be treated before advancing.
          </span>
        )}
      </div>
    </div>
  );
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
  const verticalCount = mergedRegions.filter((r) => r.direction !== 'horizontal').length;
  const horizontalCount = mergedRegions.length - verticalCount;
  const isAllConfirmed = unconfirmed.total === 0;
  const mergedColumns = getMergedColumnHeaders(mergedRegions);

  const setDefaultVertical = (action: 'fill' | 'keep_blank') => {
    onChange({ ...mergeRules, default_vertical: action });
  };

  const setDefaultHorizontal = (action: 'fill' | 'keep_blank' | 'ignore_row') => {
    onChange({ ...mergeRules, default_horizontal: action });
  };

  const setColumnOverride = (column: string, action: MergeOverrideValue) => {
    if (!column || isUnsafePathSegment(column)) return;
    onChange({
      ...mergeRules,
      column_overrides: updateMergeOverrides(mergeRules.column_overrides, column, action),
    });
  };

  const setRegionOverride = (regionId: string, action: MergeOverrideValue) => {
    if (!regionId || isUnsafePathSegment(regionId)) return;
    onChange({
      ...mergeRules,
      region_overrides: updateMergeOverrides(mergeRules.region_overrides, regionId, action),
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
        <MergeBannerStatusText
          isAllConfirmed={isAllConfirmed}
          totalRegions={mergedRegions.length}
          unconfirmedTotal={unconfirmed.total}
          unconfirmedVertical={unconfirmed.vertical}
          unconfirmedHorizontal={unconfirmed.horizontal}
        />

        <MergePolicyControls
          verticalCount={verticalCount}
          horizontalCount={horizontalCount}
          mergeRules={mergeRules}
          isAllConfirmed={isAllConfirmed}
          expanded={expanded}
          suggestedProfileName={suggestedProfileName}
          suggestedMergeRules={suggestedMergeRules}
          onConfirmSuggested={onConfirmSuggested}
          onSetDefaultVertical={setDefaultVertical}
          onSetDefaultHorizontal={setDefaultHorizontal}
          onToggleExpanded={() => setExpanded((prev) => !prev)}
        />
      </div>

      {expanded && (
        <MergeOverridesPanel
          mergedColumns={mergedColumns}
          mergedRegions={mergedRegions}
          mergeRules={mergeRules}
          onSetColumnOverride={setColumnOverride}
          onSetRegionOverride={setRegionOverride}
        />
      )}
    </div>
  );
}
