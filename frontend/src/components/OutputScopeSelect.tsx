import type { OutputScope } from '../types/domain';
import { ALL_SCOPE } from '../utils/outputScope';
import type { OutputScopeOptions } from '../utils/outputScope';

interface OutputScopeSelectProps {
  scope: OutputScope;
  options: OutputScopeOptions;
  disabled?: boolean;
  onScopeChange: (scope: OutputScope) => void;
}

export function OutputScopeSelect({
  scope,
  options,
  disabled = false,
  onScopeChange,
}: OutputScopeSelectProps) {
  return (
    <select
      aria-label="Output Scope"
      value={scope}
      disabled={disabled}
      onChange={(event) => onScopeChange(event.target.value as OutputScope)}
      className="rounded border px-2 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      style={{
        borderColor: 'var(--ms-border-strong)',
        backgroundColor: 'var(--ms-surface)',
        color: 'var(--ms-fg)',
      }}
    >
      <option value={ALL_SCOPE}>All Selected (Combined)</option>
      {options.files.length > 0 && (
        <optgroup label="By Source File">
          {options.files.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </optgroup>
      )}
      {options.tables.length > 0 && (
        <optgroup label="By Source Table (Multi-sheet files)">
          {options.tables.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}
