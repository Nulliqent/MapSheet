import { GitCompare, Loader2 } from 'lucide-react';
import type { ExportAction, SendToCompareTarget } from '../types/domain';

interface Step4SendToCompareControlProps {
  hasBaselineData: boolean;
  disabled: boolean;
  exportingAction: ExportAction | null;
  onSendToCompare: (target: SendToCompareTarget) => void;
}

const TARGET_BTN_CLASS =
  'border-l px-2 py-1.5 text-[11px] font-semibold ms-mono transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

export function Step4SendToCompareControl({
  hasBaselineData,
  disabled,
  exportingAction,
  onSendToCompare,
}: Step4SendToCompareControlProps) {
  const autoTargetLabel = hasBaselineData ? 'B' : 'A';
  const smartTooltip = hasBaselineData
    ? 'Baseline JSON (A) has data — loads Output Records into Comparison JSON (B)'
    : 'Baseline JSON (A) is empty — loads Output Records into Baseline JSON (A)';

  return (
    <div
      role="group"
      aria-label="Send to JSON Compare"
      className="inline-flex items-center rounded border overflow-hidden"
      style={{ borderColor: 'var(--ms-primary)' }}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSendToCompare('auto')}
        title={smartTooltip}
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          backgroundColor: 'var(--ms-primary-soft)',
          color: 'var(--ms-primary)',
        }}
      >
        {exportingAction === 'compare' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>Send to JSON Compare</span>
        <span
          aria-hidden="true"
          className="ms-mono rounded px-1 py-0.5 text-[10px] font-semibold"
          style={{
            backgroundColor: 'var(--ms-surface)',
            color: 'var(--ms-primary)',
          }}
        >
          → {autoTargetLabel}
        </span>
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onSendToCompare('baseline')}
        aria-label="Send directly to Baseline (A)"
        title="Load Output Records directly into Baseline JSON (A)"
        className={TARGET_BTN_CLASS}
        style={{
          borderColor: 'var(--ms-primary)',
          backgroundColor: 'var(--ms-surface)',
          color: 'var(--ms-fg)',
        }}
      >
        Baseline (A)
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onSendToCompare('comparison')}
        aria-label="Send directly to Comparison (B)"
        title="Load Output Records directly into Comparison JSON (B)"
        className={TARGET_BTN_CLASS}
        style={{
          borderColor: 'var(--ms-primary)',
          backgroundColor: 'var(--ms-surface)',
          color: 'var(--ms-fg)',
        }}
      >
        Comparison (B)
      </button>
    </div>
  );
}
