import { AlertTriangle, X } from 'lucide-react';

interface JsonTreeColumnSlotProps {
  fieldPath: string;
  selectedCol: string;
  slotIndex: number;
  sourceHeaders: string[];
  onSelectColumn: (slotIndex: number, value: string) => void;
  onRemoveColumn: (slotIndex: number) => void;
}

export function JsonTreeColumnSlot({
  fieldPath,
  selectedCol,
  slotIndex,
  sourceHeaders,
  onSelectColumn,
  onRemoveColumn,
}: JsonTreeColumnSlotProps) {
  const isMissingCol = selectedCol !== '' && !sourceHeaders.includes(selectedCol);
  return (
    <div className="inline-flex items-center gap-1">
      {slotIndex > 0 && (
        <span className="text-[11px] font-semibold" style={{ color: 'var(--ms-fg-muted)' }}>
          +
        </span>
      )}
      <select
        aria-label={`Source column ${slotIndex + 1} for ${fieldPath}`}
        value={selectedCol}
        onChange={(e) => onSelectColumn(slotIndex, e.target.value)}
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
          onClick={() => onRemoveColumn(slotIndex)}
          className="flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
          style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
