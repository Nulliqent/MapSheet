import { Eye, EyeOff, Filter, X } from 'lucide-react';
import type { ColumnGarbageRule } from '../types/domain';

interface RowIgnoreToolbarProps {
  manualRanges: string;
  columnRules: ColumnGarbageRule[];
  showIgnoredInline: boolean;
  showInlineToggle: boolean;
  onManualRangesChange: (value: string) => void;
  onRemoveColumnRule: (rule: ColumnGarbageRule) => void;
  onToggleShowIgnoredInline: () => void;
}

export function RowIgnoreToolbar({
  manualRanges,
  columnRules,
  showIgnoredInline,
  showInlineToggle,
  onManualRangesChange,
  onRemoveColumnRule,
  onToggleShowIgnoredInline,
}: RowIgnoreToolbarProps) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <div className="flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ms-fg-muted)' }} aria-hidden="true" />
          <label
            htmlFor="ignore-ranges-input"
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ms-fg-muted)' }}
          >
            Ignore Rows
          </label>
          <input
            id="ignore-ranges-input"
            type="text"
            placeholder="e.g. 2, 5-8"
            value={manualRanges}
            onChange={(e) => onManualRangesChange(e.target.value)}
            className="ms-mono w-32 rounded border px-2 py-1 text-xs"
            style={{
              backgroundColor: 'var(--ms-ground)',
              borderColor: 'var(--ms-border-strong)',
              color: 'var(--ms-fg)',
            }}
          />
        </div>

        {columnRules.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {columnRules.map((rule) => {
              const key = `${rule.column}::${rule.match_empty ? '__EMPTY__' : rule.value}`;
              const valLabel =
                rule.match_empty || rule.value.trim() === ''
                  ? '(empty)'
                  : `"${rule.value.trim()}"`;
              return (
                <span
                  key={key}
                  className="ms-mono inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--ms-warning-soft)',
                    borderColor: 'var(--ms-warning)',
                    color: 'var(--ms-warning)',
                  }}
                >
                  <span>
                    {rule.column} = {valLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveColumnRule(rule)}
                    aria-label={`Remove ignore rule ${rule.column} = ${valLabel}`}
                    className="rounded p-0.5 hover:opacity-75 cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              );
            })}
          </div>
        ) : (
          <span className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
            Click any data cell below to add a column garbage-value rule.
          </span>
        )}
      </div>

      {showInlineToggle && (
        <button
          type="button"
          onClick={onToggleShowIgnoredInline}
          aria-pressed={showIgnoredInline}
          className="flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 cursor-pointer"
          style={{
            borderColor: 'var(--ms-border-strong)',
            backgroundColor: showIgnoredInline ? 'var(--ms-surface-subtle)' : 'var(--ms-ground)',
            color: 'var(--ms-fg)',
          }}
        >
          {showIgnoredInline ? (
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{showIgnoredInline ? 'Showing ignored inline' : 'Hiding ignored rows'}</span>
        </button>
      )}
    </div>
  );
}
