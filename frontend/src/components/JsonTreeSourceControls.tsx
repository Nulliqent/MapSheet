import { AlertTriangle, Plus, X } from 'lucide-react';
import type { FieldMappingRule } from '../types/domain';
import { buildKeyedColumnSlots } from '../utils/mappingHelpers';

interface JsonTreeSourceControlsProps {
  fieldPath: string;
  rule: FieldMappingRule;
  sourceHeaders: string[];
  onUpdateRule: (
    targetPath: string,
    updater: (prev: FieldMappingRule) => FieldMappingRule,
  ) => void;
}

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
          onUpdateRule(fieldPath, (prev) => ({
            ...prev,
            constant_value: e.target.value,
          }))
        }
        placeholder="Constant value..."
        className="ms-mono h-6 w-36 rounded border px-1.5 text-[11px]"
        style={{
          backgroundColor: 'var(--ms-ground)',
          borderColor: 'var(--ms-border-strong)',
          color: 'var(--ms-fg)',
        }}
      />
    );
  }

  const colSlots = rule.source_columns.length > 0 ? rule.source_columns : [''];
  const keyedSlots = buildKeyedColumnSlots(fieldPath, colSlots);

  const handleSelectColumn = (slotIndex: number, val: string) => {
    onUpdateRule(fieldPath, (prev) => {
      const nextCols = prev.source_columns.length > 0 ? [...prev.source_columns] : [''];
      nextCols[slotIndex] = val;
      if (nextCols.length === 1 && nextCols[0] === '') {
        return { ...prev, source_columns: [] };
      }
      return { ...prev, source_columns: nextCols };
    });
  };

  const handleRemoveColumn = (slotIndex: number) => {
    onUpdateRule(fieldPath, (prev) => ({
      ...prev,
      source_columns: prev.source_columns.filter((_, i) => i !== slotIndex),
    }));
  };

  const handleAddColumn = () => {
    onUpdateRule(fieldPath, (prev) => {
      const base = prev.source_columns.length > 0 ? prev.source_columns : [''];
      return {
        ...prev,
        source_columns: [...base, ''],
      };
    });
  };

  return (
    <>
      {keyedSlots.map(({ key, selectedCol, slotIndex }) => {
        const isMissingCol = selectedCol !== '' && !sourceHeaders.includes(selectedCol);
        return (
          <div key={key} className="inline-flex items-center gap-1">
            {slotIndex > 0 && (
              <span className="text-[11px] font-semibold" style={{ color: 'var(--ms-fg-muted)' }}>
                +
              </span>
            )}
            <select
              aria-label={`Source column ${slotIndex + 1} for ${fieldPath}`}
              value={selectedCol}
              onChange={(e) => handleSelectColumn(slotIndex, e.target.value)}
              className="ms-mono h-6 rounded border px-1.5 text-[11px]"
              style={{
                backgroundColor: isMissingCol ? 'var(--ms-warning-soft)' : 'var(--ms-ground)',
                borderColor: isMissingCol ? 'var(--ms-warning)' : 'var(--ms-border-strong)',
                color: isMissingCol ? 'var(--ms-warning)' : 'var(--ms-fg)',
              }}
            >
              <option value="">— Unmapped —</option>
              {isMissingCol && <option value={selectedCol}>{selectedCol} (missing)</option>}
              {sourceHeaders.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>

            {isMissingCol && (
              <span
                data-testid={`json-tree-missing-col-${fieldPath}`}
                title={`Missing source column: ${selectedCol}`}
                className="inline-flex items-center gap-0.5 rounded border px-1 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: 'var(--ms-warning-soft)',
                  borderColor: 'var(--ms-warning)',
                  color: 'var(--ms-warning)',
                }}
              >
                <AlertTriangle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                <span>missing</span>
              </span>
            )}

            {slotIndex > 0 && (
              <button
                type="button"
                aria-label={`Remove column ${slotIndex + 1} for ${fieldPath}`}
                onClick={() => handleRemoveColumn(slotIndex)}
                className="flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
                style={{
                  borderColor: 'var(--ms-border)',
                  color: 'var(--ms-fg-muted)',
                }}
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}

      <button
        type="button"
        aria-label={`Add source column for ${fieldPath}`}
        onClick={handleAddColumn}
        className="inline-flex h-6 items-center gap-0.5 rounded border px-1.5 text-[10px] font-medium cursor-pointer"
        style={{
          borderColor: 'var(--ms-border)',
          color: 'var(--ms-fg-muted)',
        }}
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
              onUpdateRule(fieldPath, (prev) => ({
                ...prev,
                separator: e.target.value,
              }))
            }
            className="ms-mono h-6 w-12 rounded border px-1.5 text-[11px]"
            style={{
              backgroundColor: 'var(--ms-ground)',
              borderColor: 'var(--ms-border-strong)',
              color: 'var(--ms-fg)',
            }}
          />
        </label>
      )}
    </>
  );
}
