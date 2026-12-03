import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  EyeOff,
  Filter,
  Loader2,
} from 'lucide-react';
import type { ExportMode } from '../types/domain';

export type PreviewViewMode = 'all' | 'errors' | 'ignored';

interface PreviewSummaryBarProps {
  totalRows: number;
  selectedTableCount: number;
  validRows: number;
  invalidRows: number;
  ignoredCount: number;
  viewMode: PreviewViewMode;
  exportMode: ExportMode;
  exportingAction: 'download' | 'copy' | null;
  copied: boolean;
  onViewModeChange: (mode: PreviewViewMode) => void;
  onExportModeChange: (mode: ExportMode) => void;
  onCopyJson: () => void;
  onDownloadJson: () => void;
}

function segmentStyle(active: boolean, activeColor = 'var(--ms-fg)') {
  return {
    backgroundColor: active ? 'var(--ms-surface)' : 'transparent',
    color: active ? activeColor : 'var(--ms-fg-muted)',
  };
}

export function PreviewSummaryBar({
  totalRows,
  selectedTableCount,
  validRows,
  invalidRows,
  ignoredCount,
  viewMode,
  exportMode,
  exportingAction,
  copied,
  onViewModeChange,
  onExportModeChange,
  onCopyJson,
  onDownloadJson,
}: PreviewSummaryBarProps) {
  return (
    <section
      aria-label="Validation summary and export controls"
      className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5"
      style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold" style={{ color: 'var(--ms-fg)' }}>
            <span className="ms-mono">{totalRows}</span> Output Records
          </span>
          <span style={{ color: 'var(--ms-fg-muted)' }}>
            ({selectedTableCount} Source {selectedTableCount === 1 ? 'Table' : 'Tables'})
          </span>
        </div>

        <span
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ms-mono"
          style={{ backgroundColor: 'var(--ms-success-soft)', color: 'var(--ms-success)' }}
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {validRows} valid
        </span>

        <span
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ms-mono"
          style={{
            backgroundColor: invalidRows > 0 ? 'var(--ms-danger-soft)' : 'var(--ms-surface-subtle)',
            color: invalidRows > 0 ? 'var(--ms-danger)' : 'var(--ms-fg-muted)',
          }}
        >
          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
          {invalidRows} invalid
        </span>

        <span
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ms-mono"
          style={{
            backgroundColor: ignoredCount > 0 ? 'var(--ms-warning-soft)' : 'var(--ms-surface-subtle)',
            color: ignoredCount > 0 ? 'var(--ms-warning)' : 'var(--ms-fg-muted)',
          }}
        >
          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          {ignoredCount} ignored
        </span>

        <div
          role="group"
          aria-label="Filter Output Records"
          className="inline-flex items-center rounded border p-0.5"
          style={{ borderColor: 'var(--ms-border)', backgroundColor: 'var(--ms-surface-subtle)' }}
        >
          <button
            type="button"
            aria-pressed={viewMode === 'all'}
            onClick={() => onViewModeChange('all')}
            className="flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={segmentStyle(viewMode === 'all')}
          >
            All rows
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'errors'}
            onClick={() => onViewModeChange('errors')}
            className="flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={segmentStyle(viewMode === 'errors', 'var(--ms-danger)')}
          >
            <Filter className="h-3 w-3" aria-hidden="true" />
            Invalid rows only
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'ignored'}
            onClick={() => onViewModeChange('ignored')}
            className="flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={segmentStyle(viewMode === 'ignored', 'var(--ms-warning)')}
          >
            <EyeOff className="h-3 w-3" aria-hidden="true" />
            Ignored rows ({ignoredCount})
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Invalid row export mode"
          className="inline-flex items-center rounded border p-0.5"
          style={{ borderColor: 'var(--ms-border)', backgroundColor: 'var(--ms-surface-subtle)' }}
        >
          <button
            type="button"
            aria-pressed={exportMode === 'fallback'}
            onClick={() => onExportModeChange('fallback')}
            className="rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={segmentStyle(exportMode === 'fallback')}
          >
            Include with null fallback
          </button>
          <button
            type="button"
            aria-pressed={exportMode === 'skip_invalid'}
            onClick={() => onExportModeChange('skip_invalid')}
            className="rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={segmentStyle(exportMode === 'skip_invalid')}
          >
            Skip invalid rows
          </button>
        </div>

        <button
          type="button"
          disabled={exportingAction !== null}
          onClick={onCopyJson}
          className="flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50"
          style={{
            borderColor: copied ? 'var(--ms-success)' : 'var(--ms-border-strong)',
            backgroundColor: copied ? 'var(--ms-success-soft)' : 'var(--ms-surface)',
            color: copied ? 'var(--ms-success)' : 'var(--ms-fg)',
          }}
        >
          {exportingAction === 'copy' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : copied ? (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copied ? 'Copied!' : 'Copy to Clipboard'}</span>
        </button>

        <button
          type="button"
          disabled={exportingAction !== null}
          onClick={onDownloadJson}
          className="flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors duration-150 cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: 'var(--ms-primary)', color: 'var(--ms-primary-fg)' }}
        >
          {exportingAction === 'download' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Download .json</span>
        </button>
      </div>
    </section>
  );
}
