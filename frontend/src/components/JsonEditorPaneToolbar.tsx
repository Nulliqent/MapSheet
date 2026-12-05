import { ArrowDownAZ, Minimize2, Sparkles, Trash2, Upload } from 'lucide-react';
import type { CompareTarget, ParsedJsonState } from '../types/jsonCompare';

interface JsonEditorPaneToolbarProps {
  target: CompareTarget;
  title: string;
  badge: 'A' | 'B';
  filename: string | null;
  parsed: ParsedJsonState;
  error: string | null;
  onBrowseFile: () => void;
  onFormat: () => void;
  onMinify: () => void;
  onSortKeys: () => void;
  onClear: () => void;
}

const ACTION_BTN_CLASS =
  'inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors duration-150 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed';

const ACTION_BTN_STYLE = {
  borderColor: 'var(--ms-border-strong)',
  backgroundColor: 'var(--ms-surface)',
  color: 'var(--ms-fg)',
};

export function JsonEditorPaneToolbar({
  target,
  title,
  badge,
  filename,
  parsed,
  error,
  onBrowseFile,
  onFormat,
  onMinify,
  onSortKeys,
  onClear,
}: JsonEditorPaneToolbarProps) {
  const textareaId = `${target}-json-editor`;
  const targetLabel = target === 'baseline' ? 'Baseline' : 'Comparison';
  const isValid = parsed.status === 'valid';
  const isEmpty = parsed.status === 'empty';

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
      style={{
        backgroundColor: 'var(--ms-surface-subtle)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <div className="flex min-w-[220px] flex-1 items-center gap-2">
        <span
          className="ms-mono inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-semibold"
          style={{
            backgroundColor: 'var(--ms-primary-soft)',
            color: 'var(--ms-primary)',
          }}
        >
          {badge}
        </span>
        <label
          htmlFor={textareaId}
          className="shrink-0 whitespace-nowrap text-xs font-semibold"
          style={{ color: 'var(--ms-fg)' }}
        >
          {title}
        </label>
        {filename && (
          <span
            className="ms-mono min-w-0 max-w-[140px] truncate rounded border px-1.5 py-0.5 text-[10px]"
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
        <span
          className="ms-mono shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-medium"
          style={{
            backgroundColor: error
              ? 'var(--ms-danger-soft)'
              : isValid
                ? 'var(--ms-success-soft)'
                : 'var(--ms-surface)',
            color: error
              ? 'var(--ms-danger)'
              : isValid
                ? 'var(--ms-success)'
                : 'var(--ms-fg-muted)',
          }}
        >
          {error ? 'Invalid JSON' : isValid ? 'Valid JSON' : 'Empty'}
        </span>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={onBrowseFile}
          aria-label={`Browse ${targetLabel} .json file`}
          className={ACTION_BTN_CLASS}
          style={ACTION_BTN_STYLE}
        >
          <Upload className="h-3 w-3" aria-hidden="true" />
          <span>Upload .json</span>
        </button>
        <button
          type="button"
          disabled={!isValid}
          onClick={onFormat}
          aria-label={`Format ${targetLabel}`}
          className={ACTION_BTN_CLASS}
          style={ACTION_BTN_STYLE}
        >
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          <span>Format</span>
        </button>
        <button
          type="button"
          disabled={!isValid}
          onClick={onMinify}
          aria-label={`Minify ${targetLabel}`}
          className={ACTION_BTN_CLASS}
          style={ACTION_BTN_STYLE}
        >
          <Minimize2 className="h-3 w-3" aria-hidden="true" />
          <span>Minify</span>
        </button>
        <button
          type="button"
          disabled={!isValid}
          onClick={onSortKeys}
          aria-label={`Sort keys in ${targetLabel}`}
          className={ACTION_BTN_CLASS}
          style={ACTION_BTN_STYLE}
        >
          <ArrowDownAZ className="h-3 w-3" aria-hidden="true" />
          <span>Sort Keys</span>
        </button>
        <button
          type="button"
          disabled={isEmpty && !error}
          onClick={onClear}
          aria-label={`Clear ${targetLabel}`}
          className={ACTION_BTN_CLASS}
          style={{
            ...ACTION_BTN_STYLE,
            color: 'var(--ms-fg-muted)',
          }}
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
          <span>Clear</span>
        </button>
      </div>
    </div>
  );
}
