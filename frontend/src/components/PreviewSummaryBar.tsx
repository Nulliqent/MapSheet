import { Check, Copy, Download, EyeOff, Filter, Loader2 } from 'lucide-react';
import type {
  ExportAction,
  ExportMode,
  OutputScope,
  PreviewViewMode,
  SendToCompareTarget,
} from '../types/domain';
import type { OutputScopeOptions } from '../utils/outputScope';
import { OutputScopeSelect } from './OutputScopeSelect';
import { PreviewSummaryCounters } from './PreviewSummaryCounters';
import { Step4SendToCompareControl } from './Step4SendToCompareControl';

interface PreviewSummaryBarProps {
  totalRows: number;
  selectedTableCount: number;
  validRows: number;
  invalidRows: number;
  ignoredCount: number;
  viewMode: PreviewViewMode;
  scope: OutputScope;
  scopeOptions: OutputScopeOptions;
  exportMode: ExportMode;
  exportingAction: ExportAction | null;
  copied: boolean;
  hasBaselineData?: boolean;
  onViewModeChange: (mode: PreviewViewMode) => void;
  onScopeChange: (scope: OutputScope) => void;
  onExportModeChange: (mode: ExportMode) => void;
  onCopyJson: () => void;
  onDownloadJson: () => void;
  onSendToJsonCompare?: (target: SendToCompareTarget) => void;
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
  scope,
  scopeOptions,
  exportMode,
  exportingAction,
  copied,
  hasBaselineData = false,
  onViewModeChange,
  onScopeChange,
  onExportModeChange,
  onCopyJson,
  onDownloadJson,
  onSendToJsonCompare,
}: PreviewSummaryBarProps) {
  const isExporting = exportingAction !== null;

  return (
    <section
      aria-label="Validation summary and export controls"
      className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5"
      style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <PreviewSummaryCounters
          totalRows={totalRows}
          selectedTableCount={selectedTableCount}
          validRows={validRows}
          invalidRows={invalidRows}
          ignoredCount={ignoredCount}
        />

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
        <OutputScopeSelect
          scope={scope}
          options={scopeOptions}
          disabled={isExporting}
          onScopeChange={onScopeChange}
        />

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
          disabled={isExporting}
          onClick={onCopyJson}
          className="flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
          disabled={isExporting}
          onClick={onDownloadJson}
          className="flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: 'var(--ms-primary)', color: 'var(--ms-primary-fg)' }}
        >
          {exportingAction === 'download' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Download .json</span>
        </button>

        {onSendToJsonCompare && (
          <Step4SendToCompareControl
            hasBaselineData={hasBaselineData}
            disabled={isExporting || totalRows === 0}
            exportingAction={exportingAction}
            onSendToCompare={onSendToJsonCompare}
          />
        )}
      </div>
    </section>
  );
}
