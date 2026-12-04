import { Check, Copy, Download } from 'lucide-react';

interface JsonCompareExportControlsProps {
  copiedReport: boolean;
  onCopyDiffReport: () => void;
  onDownloadDiffReport: () => void;
  onDownloadSortedBaseline: () => void;
  onDownloadSortedComparison: () => void;
}

const SECONDARY_BTN_CLASS =
  'inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 cursor-pointer';

const SECONDARY_BTN_STYLE = {
  borderColor: 'var(--ms-border-strong)',
  backgroundColor: 'var(--ms-surface)',
  color: 'var(--ms-fg)',
};

export function JsonCompareExportControls({
  copiedReport,
  onCopyDiffReport,
  onDownloadDiffReport,
  onDownloadSortedBaseline,
  onDownloadSortedComparison,
}: JsonCompareExportControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={onCopyDiffReport}
        className={SECONDARY_BTN_CLASS}
        style={{
          borderColor: copiedReport ? 'var(--ms-success)' : 'var(--ms-border-strong)',
          backgroundColor: copiedReport ? 'var(--ms-success-soft)' : 'var(--ms-surface)',
          color: copiedReport ? 'var(--ms-success)' : 'var(--ms-fg)',
        }}
      >
        {copiedReport ? (
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{copiedReport ? 'Copied!' : 'Copy Diff Report JSON'}</span>
      </button>

      <button
        type="button"
        onClick={onDownloadDiffReport}
        className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 cursor-pointer"
        style={{
          backgroundColor: 'var(--ms-primary)',
          color: 'var(--ms-primary-fg)',
        }}
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Download Diff Report JSON</span>
      </button>

      <button
        type="button"
        onClick={onDownloadSortedBaseline}
        className={SECONDARY_BTN_CLASS}
        style={SECONDARY_BTN_STYLE}
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Download Sorted Baseline JSON</span>
      </button>

      <button
        type="button"
        onClick={onDownloadSortedComparison}
        className={SECONDARY_BTN_CLASS}
        style={SECONDARY_BTN_STYLE}
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Download Sorted Comparison JSON</span>
      </button>
    </div>
  );
}
