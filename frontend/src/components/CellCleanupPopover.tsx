import { useEffect, useRef } from 'react';
import { Ban, X } from 'lucide-react';
import type { MergedRegion } from '../types/domain';

export interface CellCleanupPopoverProps {
  rowNumber: number;
  columnHeader: string;
  displayValue: string;
  isRuleActive: boolean;
  matchingCount: number;
  region: MergedRegion | null;
  top: number;
  left: number;
  onToggleColumnRule: () => void;
  onRegionOverride: (regionId: string, action: 'fill' | 'keep_blank' | 'ignore_row') => void;
  onSetHeaderRow: (rowNumber: number) => void;
  onClose: () => void;
}

export function CellCleanupPopover({
  rowNumber,
  columnHeader,
  displayValue,
  isRuleActive,
  matchingCount,
  region,
  top,
  left,
  onToggleColumnRule,
  onRegionOverride,
  onSetHeaderRow,
  onClose,
}: CellCleanupPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handlePointer = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handlePointer);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handlePointer);
    };
  }, [onClose]);

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Cell cleanup actions"
      className="fixed z-50 w-72 rounded-md border p-3 shadow-lg"
      style={{
        top,
        left,
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border-strong)',
        color: 'var(--ms-fg)',
      }}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ms-fg-muted)' }}
          >
            Row {rowNumber} · {columnHeader}
          </div>
          <div
            className="ms-mono mt-0.5 truncate text-xs font-semibold"
            style={{ color: 'var(--ms-fg)' }}
          >
            {displayValue}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close cell menu"
          className="rounded p-0.5 cursor-pointer"
          style={{ color: 'var(--ms-fg-muted)' }}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => {
            onToggleColumnRule();
            onClose();
          }}
          className="flex w-full items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-left text-xs font-medium transition-colors duration-150 cursor-pointer"
          style={{
            backgroundColor: isRuleActive ? 'var(--ms-danger-soft)' : 'var(--ms-warning-soft)',
            borderColor: isRuleActive ? 'var(--ms-danger)' : 'var(--ms-warning)',
            color: isRuleActive ? 'var(--ms-danger)' : 'var(--ms-warning)',
          }}
        >
          <span className="flex items-center gap-1.5 truncate">
            <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {isRuleActive ? 'Remove ignore rule' : 'Ignore matching rows'}
            </span>
          </span>
          <span className="ms-mono shrink-0 text-[10px] font-semibold">{matchingCount} {matchingCount === 1 ? 'row' : 'rows'}</span>
        </button>

        {region && (
          <div
            className="rounded border p-2"
            style={{
              backgroundColor: 'var(--ms-ground)',
              borderColor: 'var(--ms-border)',
            }}
          >
            <div
              className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase"
              style={{ color: 'var(--ms-fg-muted)' }}
            >
              <span>Merged Region {region.id}</span>
              <span>{region.direction}</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['fill', 'keep_blank', 'ignore_row'] as const).map((action) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => {
                    onRegionOverride(region.id, action);
                    onClose();
                  }}
                  className="rounded border px-1.5 py-1 text-[10px] font-medium cursor-pointer"
                  style={{
                    borderColor: 'var(--ms-border-strong)',
                    backgroundColor: 'var(--ms-surface)',
                    color: 'var(--ms-fg)',
                  }}
                >
                  {action === 'fill' ? 'Fill' : action === 'keep_blank' ? 'Blank' : 'Ignore'}
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            onSetHeaderRow(rowNumber);
            onClose();
          }}
          className="flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-xs transition-colors duration-150 cursor-pointer"
          style={{
            borderColor: 'var(--ms-border)',
            backgroundColor: 'var(--ms-ground)',
            color: 'var(--ms-fg-muted)',
          }}
        >
          <span>Set row {rowNumber} as Header Row</span>
        </button>
      </div>
    </div>
  );
}
