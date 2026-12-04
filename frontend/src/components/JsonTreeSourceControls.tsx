import { Plus } from 'lucide-react';
import type { FieldMappingRule } from '../types/domain';
import {
  appendSlotColumn,
  buildKeyedColumnSlots,
  removeSlotColumn,
  updateSlotColumn,
} from '../utils/mappingHelpers';
import { JsonTreeColumnSlot } from './JsonTreeColumnSlot';

interface JsonTreeSourceControlsProps {
  fieldPath: string;
  rule: FieldMappingRule;
  sourceHeaders: string[];
  onUpdateRule: (
    targetPath: string,
    updater: (prev: FieldMappingRule) => FieldMappingRule,
  ) => void;
}

const inputStyle = {
  backgroundColor: 'var(--ms-ground)',
  borderColor: 'var(--ms-border-strong)',
  color: 'var(--ms-fg)',
};

export function JsonTreeSourceControls({
  fieldPath,
  rule,
  sourceHeaders,
  onUpdateRule,
}: JsonTreeSourceControlsProps) {
  if (rule.use_constant) {
    return (
      <input
        type="text"
        aria-label={`Constant value for ${fieldPath}`}
        value={rule.constant_value === null ? '' : String(rule.constant_value)}
        onChange={(e) =>
          onUpdateRule(fieldPath, (prev) => ({ ...prev, constant_value: e.target.value }))
        }
        placeholder="Constant value..."
        className="ms-mono h-6 w-36 rounded border px-1.5 text-[11px]"
        style={inputStyle}
      />
    );
  }

  const colSlots = rule.source_columns.length > 0 ? rule.source_columns : [''];
  const keyedSlots = buildKeyedColumnSlots(fieldPath, colSlots);

  return (
    <>
      {keyedSlots.map(({ key, selectedCol, slotIndex }) => (
        <JsonTreeColumnSlot
          key={key}
          fieldPath={fieldPath}
          selectedCol={selectedCol}
          slotIndex={slotIndex}
          sourceHeaders={sourceHeaders}
          onSelectColumn={(index, value) =>
            onUpdateRule(fieldPath, (prev) => updateSlotColumn(prev, index, value))
          }
          onRemoveColumn={(index) =>
            onUpdateRule(fieldPath, (prev) => removeSlotColumn(prev, index))
          }
        />
      ))}

      <button
        type="button"
        aria-label={`Add source column for ${fieldPath}`}
        onClick={() => onUpdateRule(fieldPath, appendSlotColumn)}
        className="inline-flex h-6 items-center gap-0.5 rounded border px-1.5 text-[10px] font-medium cursor-pointer"
        style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
        title="Concatenate another Source Column"
      >
        <Plus className="h-3 w-3" aria-hidden="true" />
        <span>Col</span>
      </button>

      {colSlots.length > 1 && (
        <label className="inline-flex items-center gap-1 text-[10px]">
          <span style={{ color: 'var(--ms-fg-muted)' }}>sep</span>
          <input
            type="text"
            aria-label={`Separator for ${fieldPath}`}
            value={rule.separator}
            onChange={(e) =>
              onUpdateRule(fieldPath, (prev) => ({ ...prev, separator: e.target.value }))
            }
            className="ms-mono h-6 w-12 rounded border px-1.5 text-[11px]"
            style={inputStyle}
          />
        </label>
      )}
    </>
  );
}
