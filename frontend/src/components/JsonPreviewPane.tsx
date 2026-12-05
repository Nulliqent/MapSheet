import { AlertTriangle, FileJson2 } from 'lucide-react';
import type { ExportMode } from '../types/domain';
import { tokenColor } from '../utils/jsonPreview';
import type { JsonToken } from '../utils/jsonPreview';

const NUMBER_FMT = new Intl.NumberFormat('en-US');

interface JsonPreviewPaneProps {
  page: number;
  recordCount: number;
  pretty: boolean;
  exportMode: ExportMode;
  invalidRows: number;
  jsonTokens: JsonToken[];
  previewTruncated?: boolean;
  previewShownChars?: number;
  previewTotalChars?: number;
  onPrettyChange: (pretty: boolean) => void;
}

export function JsonPreviewPane({
  page,
  recordCount,
  pretty,
  exportMode,
  invalidRows,
  jsonTokens,
  previewTruncated = false,
  previewShownChars = 0,
  previewTotalChars = 0,
  onPrettyChange,
}: JsonPreviewPaneProps) {
  return (
    <section
      aria-label="Live JSON preview"
      className="flex h-[min(70vh,40rem)] min-h-0 flex-col lg:col-span-5 lg:h-auto"
      style={{ backgroundColor: 'var(--ms-surface)' }}
    >
      <div
        className="flex items-center justify-between border-b px-4 py-2"
        style={{ borderColor: 'var(--ms-border)' }}
      >
        <div className="flex items-center gap-2">
          <FileJson2
            className="h-4 w-4"
            style={{ color: 'var(--ms-primary)' }}
            aria-hidden="true"
          />
          <h2
            className="text-xs font-semibold uppercase tracking-wide"
            style={{ color: 'var(--ms-fg)' }}
          >
            JSON Preview
          </h2>
          <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
            (Page {page}: {recordCount} {recordCount === 1 ? 'record' : 'records'})
          </span>
        </div>

        <div
          role="group"
          aria-label="JSON formatting"
          className="inline-flex items-center rounded border p-0.5"
          style={{
            borderColor: 'var(--ms-border)',
            backgroundColor: 'var(--ms-surface-subtle)',
          }}
        >
          <button
            type="button"
            aria-pressed={pretty}
            onClick={() => onPrettyChange(true)}
            className="rounded px-2 py-0.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: pretty ? 'var(--ms-surface)' : 'transparent',
              color: pretty ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
            }}
          >
            Pretty
          </button>
          <button
            type="button"
            aria-pressed={!pretty}
            onClick={() => onPrettyChange(false)}
            className="rounded px-2 py-0.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: !pretty ? 'var(--ms-surface)' : 'transparent',
              color: !pretty ? 'var(--ms-fg)' : 'var(--ms-fg-muted)',
            }}
          >
            Minified
          </button>
        </div>
      </div>

      {previewTruncated && (
        <div
          role="status"
          className="flex items-center gap-2 border-b px-4 py-1.5 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--ms-warning-soft)',
            borderColor: 'var(--ms-warning)',
            color: 'var(--ms-warning)',
          }}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Preview truncated to first {NUMBER_FMT.format(previewShownChars)} of{' '}
            {NUMBER_FMT.format(previewTotalChars)} characters for browser performance. Download .json for the full export.
          </span>
        </div>
      )}

      <div
        className="min-h-0 flex-1 overflow-auto p-4"
        style={{ backgroundColor: 'var(--ms-ground)' }}
      >
        <pre
          data-testid="json-preview-code"
          className={`ms-mono m-0 text-xs leading-relaxed ${pretty ? 'whitespace-pre' : 'whitespace-pre-wrap break-all'}`}
        >
          {jsonTokens.map((tok) => (
            <span key={tok.offset} style={{ color: tokenColor(tok.type) }}>
              {tok.text}
            </span>
          ))}
        </pre>
      </div>

      <div
        className="flex items-center justify-between border-t px-4 py-1.5 text-[11px]"
        style={{
          borderColor: 'var(--ms-border)',
          backgroundColor: 'var(--ms-surface)',
          color: 'var(--ms-fg-muted)',
        }}
      >
        <span>
          Export mode:{' '}
          <strong style={{ color: 'var(--ms-fg)' }}>
            {exportMode === 'skip_invalid'
              ? `Skip invalid rows (${invalidRows} omitted)`
              : 'Include with null fallback'}
          </strong>
        </span>
        <span className="ms-mono">{pretty ? 'indent: 2' : 'compact'}</span>
      </div>
    </section>
  );
}
