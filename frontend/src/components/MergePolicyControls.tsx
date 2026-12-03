import { ArrowDown, ArrowRight, ChevronDown, ChevronUp, Layers, Sparkles } from 'lucide-react';
import type { MergeFillRules } from '../types/domain';

interface MergePolicyControlsProps {
  verticalCount: number;
  horizontalCount: number;
  mergeRules: MergeFillRules;
  isAllConfirmed: boolean;
  expanded: boolean;
  suggestedProfileName?: string | null;
  suggestedMergeRules?: MergeFillRules | null;
  onConfirmSuggested?: () => void;
  onSetDefaultVertical: (action: 'fill' | 'keep_blank') => void;
  onSetDefaultHorizontal: (action: 'fill' | 'keep_blank' | 'ignore_row') => void;
  onToggleExpanded: () => void;
}

function toggleButtonStyle(active: boolean, withLeftBorder = false) {
  return {
    ...(withLeftBorder ? { borderColor: 'var(--ms-border)' } : {}),
    backgroundColor: active ? 'var(--ms-primary)' : 'transparent',
    color: active ? 'var(--ms-primary-fg)' : 'var(--ms-fg)',
  };
}

export function MergePolicyControls({
  verticalCount,
  horizontalCount,
  mergeRules,
  isAllConfirmed,
  expanded,
  suggestedProfileName,
  suggestedMergeRules,
  onConfirmSuggested,
  onSetDefaultVertical,
  onSetDefaultHorizontal,
  onToggleExpanded,
}: MergePolicyControlsProps) {
  const showSuggestedButton =
    !isAllConfirmed && Boolean(suggestedProfileName) && Boolean(suggestedMergeRules) && Boolean(onConfirmSuggested);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {showSuggestedButton && onConfirmSuggested && (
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

      {verticalCount > 0 && (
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
            Vertical ({verticalCount})
          </span>
          <button
            type="button"
            onClick={() => onSetDefaultVertical('fill')}
            aria-pressed={mergeRules.default_vertical === 'fill'}
            className="px-2 py-1 font-medium transition-colors duration-150 cursor-pointer"
            style={toggleButtonStyle(mergeRules.default_vertical === 'fill')}
          >
            Fill down
          </button>
          <button
            type="button"
            onClick={() => onSetDefaultVertical('keep_blank')}
            aria-pressed={mergeRules.default_vertical === 'keep_blank'}
            className="border-l px-2 py-1 font-medium transition-colors duration-150 cursor-pointer"
            style={toggleButtonStyle(mergeRules.default_vertical === 'keep_blank', true)}
          >
            Keep blank
          </button>
        </div>
      )}

      {horizontalCount > 0 && (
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
            Horizontal ({horizontalCount})
          </span>
          <button
            type="button"
            onClick={() => onSetDefaultHorizontal('ignore_row')}
            aria-pressed={mergeRules.default_horizontal === 'ignore_row'}
            className="px-2 py-1 font-medium transition-colors duration-150 cursor-pointer"
            style={toggleButtonStyle(mergeRules.default_horizontal === 'ignore_row')}
          >
            Ignore row
          </button>
          <button
            type="button"
            onClick={() => onSetDefaultHorizontal('fill')}
            aria-pressed={mergeRules.default_horizontal === 'fill'}
            className="border-l px-2 py-1 font-medium transition-colors duration-150 cursor-pointer"
            style={toggleButtonStyle(mergeRules.default_horizontal === 'fill', true)}
          >
            Fill across
          </button>
          <button
            type="button"
            onClick={() => onSetDefaultHorizontal('keep_blank')}
            aria-pressed={mergeRules.default_horizontal === 'keep_blank'}
            className="border-l px-2 py-1 font-medium transition-colors duration-150 cursor-pointer"
            style={toggleButtonStyle(mergeRules.default_horizontal === 'keep_blank', true)}
          >
            Keep blank
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={onToggleExpanded}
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
  );
}
