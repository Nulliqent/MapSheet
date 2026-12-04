import { AlertCircle } from 'lucide-react';
import type { FieldErrorSummary } from '../types/domain';

interface PreviewValidationBannersProps {
  alertMessage: string | null;
  fieldErrorEntries: [string, FieldErrorSummary][];
}

export function PreviewValidationBanners({
  alertMessage,
  fieldErrorEntries,
}: PreviewValidationBannersProps) {
  return (
    <>
      {alertMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b px-4 py-2 text-xs"
          style={{
            backgroundColor: 'var(--ms-danger-soft)',
            borderColor: 'var(--ms-danger)',
            color: 'var(--ms-danger)',
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{alertMessage}</span>
        </div>
      )}

      {fieldErrorEntries.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2 border-b px-4 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--ms-surface-subtle)', borderColor: 'var(--ms-border)' }}
        >
          <span className="font-medium" style={{ color: 'var(--ms-fg-muted)' }}>
            Validation issues:
          </span>
          {fieldErrorEntries.map(([path, summary]) => (
            <span
              key={path}
              title={summary.sample_message}
              className="inline-flex items-center gap-1 rounded border px-2 py-0.5 ms-mono text-[11px]"
              style={{
                backgroundColor: 'var(--ms-danger-soft)',
                borderColor: 'var(--ms-danger)',
                color: 'var(--ms-danger)',
              }}
            >
              <span>{path}</span>
              <span>({summary.count})</span>
            </span>
          ))}
        </div>
      )}
    </>
  );
}
