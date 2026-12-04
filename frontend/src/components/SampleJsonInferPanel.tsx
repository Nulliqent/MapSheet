interface SampleJsonInferPanelProps {
  sampleJson: string;
  inferring: boolean;
  onChange: (value: string) => void;
  onClose: () => void;
  onInfer: () => void;
}

export function SampleJsonInferPanel({
  sampleJson,
  inferring,
  onChange,
  onClose,
  onInfer,
}: SampleJsonInferPanelProps) {
  return (
    <section
      className="rounded-md border p-4 space-y-3"
      style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-primary)' }}
    >
      <div className="flex items-center justify-between">
        <label htmlFor="sample-json-input" className="text-xs font-semibold" style={{ color: 'var(--ms-fg)' }}>
          Sample JSON Object (or Array of Objects)
        </label>
        <button
          type="button"
          onClick={onClose}
          className="text-xs underline cursor-pointer"
          style={{ color: 'var(--ms-fg-muted)' }}
        >
          Close
        </button>
      </div>
      <textarea
        id="sample-json-input"
        rows={5}
        value={sampleJson}
        onChange={(e) => onChange(e.target.value)}
        placeholder='{"product": {"sku": "PRD-4092-BLK", "price": 42.5, "effectiveDate": "2026-11-15"}}'
        className="ms-mono w-full rounded border p-2.5 text-xs"
        style={{
          backgroundColor: 'var(--ms-ground)',
          borderColor: 'var(--ms-border-strong)',
          color: 'var(--ms-fg)',
        }}
      />
      <div className="flex justify-end">
        <button
          type="button"
          disabled={inferring || !sampleJson.trim()}
          onClick={onInfer}
          className="rounded px-3 py-1.5 text-xs font-semibold transition-colors duration-150 disabled:opacity-45 cursor-pointer"
          style={{ backgroundColor: 'var(--ms-primary)', color: 'var(--ms-primary-fg)' }}
        >
          {inferring ? 'Inferring…' : 'Infer Fields'}
        </button>
      </div>
    </section>
  );
}
