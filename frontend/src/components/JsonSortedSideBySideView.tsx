import { useMemo } from 'react';
import { AlertTriangle, FileJson2 } from 'lucide-react';
import type { CompareTarget } from '../types/jsonCompare';
import { buildTruncatedJsonPreview } from '../utils/jsonCompareExport';
import { tokenColor } from '../utils/jsonPreview';

interface SortedJsonPaneProps {
  target: CompareTarget;
  title: string;
  badge: 'A' | 'B';
  filename: string | null;
  jsonText: string;
}

const NUMBER_FMT = new Intl.NumberFormat('en-US');

function SortedJsonPane({ target, title, badge, filename, jsonText }: SortedJsonPaneProps) {
  const preview = useMemo(() => buildTruncatedJsonPreview(jsonText), [jsonText]);

  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col rounded border overflow-hidden"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
        style={{
          backgroundColor: 'var(--ms-surface-subtle)',
          borderColor: 'var(--ms-border)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className="ms-mono inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--ms-primary-soft)',
              color: 'var(--ms-primary)',
            }}
          >
            {badge}
          </span>
          <FileJson2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ms-primary)' }} aria-hidden="true" />
          <h3 className="text-xs font-semibold" style={{ color: 'var(--ms-fg)' }}>
            {title}
          </h3>
          {filename && (
            <span
              className="ms-mono max-w-[160px] truncate rounded border px-1.5 py-0.5 text-[10px]"
              style={{
                borderColor: 'var(--ms-border-strong)',
                backgroundColor: 'var(--ms-surface)',
                color: 'var(--ms-fg-muted)',
              }}
              title={filename}
            >
              {filename}
            </span>
          )}
        </div>
        <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
          {NUMBER_FMT.format(preview.totalChars)} chars
        </span>
      </div>

      {preview.truncated && (
        <div
          role="status"
          className="flex items-center gap-2 border-b px-3 py-1.5 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--ms-warning-soft)',
            borderColor: 'var(--ms-warning)',
            color: 'var(--ms-warning)',
          }}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Preview truncated to first {NUMBER_FMT.format(preview.shownChars)} of{' '}
            {NUMBER_FMT.format(preview.totalChars)} characters for browser performance. Download the sorted JSON file for the full payload.
          </span>
        </div>
      )}

      <div
        className="max-h-[540px] min-h-[240px] overflow-auto p-3"
        style={{ backgroundColor: 'var(--ms-ground)' }}
      >
        <pre
          data-testid={`sorted-${target}-json`}
          className="ms-mono m-0 whitespace-pre text-xs leading-relaxed"
        >
          {preview.tokens.map((tok) => (
            <span key={tok.offset} style={{ color: tokenColor(tok.type) }}>
              {tok.text}
            </span>
          ))}
        </pre>
      </div>
    </section>
  );
}

interface JsonSortedSideBySideViewProps {
  baselineText: string;
  comparisonText: string;
  baselineFilename: string | null;
  comparisonFilename: string | null;
}

export function JsonSortedSideBySideView({
  baselineText,
  comparisonText,
  baselineFilename,
  comparisonFilename,
}: JsonSortedSideBySideViewProps) {
  return (
    <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-2">
      <SortedJsonPane
        target="baseline"
        title="Sorted Baseline JSON"
        badge="A"
        filename={baselineFilename}
        jsonText={baselineText}
      />
      <SortedJsonPane
        target="comparison"
        title="Sorted Comparison JSON"
        badge="B"
        filename={comparisonFilename}
        jsonText={comparisonText}
      />
    </div>
  );
}
