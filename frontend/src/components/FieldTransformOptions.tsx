import type { CasingMode, FieldMappingRule, FieldType } from '../types/domain';

interface FieldTransformOptionsProps {
  fieldPath: string;
  fieldType: FieldType;
  rule: FieldMappingRule;
  onUpdateRule: (targetPath: string, updater: (prev: FieldMappingRule) => FieldMappingRule) => void;
}

export function FieldTransformOptions({
  fieldPath,
  fieldType,
  rule,
  onUpdateRule,
}: FieldTransformOptionsProps) {
  return (
    <>
      <label
        className="inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] cursor-pointer select-none"
        style={{
          borderColor: 'var(--ms-border)',
          backgroundColor: rule.trim ? 'var(--ms-surface-subtle)' : 'transparent',
          color: 'var(--ms-fg)',
        }}
      >
        <input
          type="checkbox"
          aria-label={`Trim whitespace for ${fieldPath}`}
          checked={rule.trim}
          onChange={(e) =>
            onUpdateRule(fieldPath, (prev) => ({ ...prev, trim: e.target.checked }))
          }
        />
        <span>Trim</span>
      </label>

      <select
        aria-label={`Casing for ${fieldPath}`}
        value={rule.casing}
        onChange={(e) =>
          onUpdateRule(fieldPath, (prev) => ({
            ...prev,
            casing: e.target.value as CasingMode,
          }))
        }
        className="h-7 rounded border px-1.5 text-[11px]"
        style={{
          backgroundColor: 'var(--ms-ground)',
          borderColor: 'var(--ms-border-strong)',
          color: 'var(--ms-fg)',
        }}
      >
        <option value="none">Case: none</option>
        <option value="upper">UPPER</option>
        <option value="lower">lower</option>
      </select>

      {fieldType === 'date' && (
        <input
          type="text"
          aria-label={`Date format for ${fieldPath}`}
          value={rule.date_format ?? ''}
          onChange={(e) =>
            onUpdateRule(fieldPath, (prev) => ({
              ...prev,
              date_format: e.target.value || null,
            }))
          }
          placeholder="YYYY-MM-DD"
          className="ms-mono h-7 w-28 rounded border px-2 text-xs"
          style={{
            backgroundColor: 'var(--ms-ground)',
            borderColor: 'var(--ms-border-strong)',
            color: 'var(--ms-fg)',
          }}
          title="Date output format (defaults to ISO-8601 YYYY-MM-DD)"
        />
      )}

      <input
        type="text"
        aria-label={`Default fallback for ${fieldPath}`}
        value={rule.default_value === null ? '' : String(rule.default_value)}
        onChange={(e) =>
          onUpdateRule(fieldPath, (prev) => ({
            ...prev,
            default_value: e.target.value === '' ? null : e.target.value,
          }))
        }
        placeholder="Fallback default..."
        className="ms-mono h-7 w-28 rounded border px-2 text-xs"
        style={{
          backgroundColor: 'var(--ms-ground)',
          borderColor: 'var(--ms-border)',
          color: 'var(--ms-fg)',
        }}
      />
    </>
  );
}
