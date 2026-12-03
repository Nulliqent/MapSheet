import { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { MergedRegion, MergeFillRules } from '../types/domain';
import { countUnconfirmedMerges } from '../utils/tableCleanup';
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

  const mergedColumns = Array.from(
    new Set(mergedRegions.map((r) => r.column_header).filter((h): h is string => Boolean(h))),
  );

  const setDefaultVertical = (action: 'fill' | 'keep_blank') => {
    onChange({ ...mergeRules, default_vertical: action });
  };

  const setDefaultHorizontal = (action: 'fill' | 'keep_blank' | 'ignore_row') => {
    onChange({ ...mergeRules, default_horizontal: action });
  };

  const setColumnOverride = (column: string, action: MergeOverrideValue) => {
    const nextOverrides = { ...mergeRules.column_overrides };
    if (action === 'inherit') {
      delete nextOverrides[column];
    } else {
      nextOverrides[column] = action;
    }
    onChange({ ...mergeRules, column_overrides: nextOverrides });
  };

  const setRegionOverride = (regionId: string, action: MergeOverrideValue) => {
    const nextOverrides = { ...mergeRules.region_overrides };
    if (action === 'inherit') {
      delete nextOverrides[regionId];
    } else {
      nextOverrides[regionId] = action;
    }
    onChange({ ...mergeRules, region_overrides: nextOverrides });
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
                {formatDirectionSummary(unconfirmed.vertical, unconfirmed.horizontal)}. Confirm how
                merged cells should be treated before advancing.
              </span>
            )}
          </div>
        </div>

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
