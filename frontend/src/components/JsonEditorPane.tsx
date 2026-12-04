import { useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import type { CompareTarget, ParsedJsonState } from '../types/jsonCompare';
import { JsonEditorPaneToolbar } from './JsonEditorPaneToolbar';

interface JsonEditorPaneProps {
  target: CompareTarget;
  title: string;
  badge: 'A' | 'B';
  value: string;
  filename: string | null;
  parsed: ParsedJsonState;
  error: string | null;
  onChange: (value: string) => void;
  onFileLoad: (file: File) => void;
  onFormat: () => void;
  onMinify: () => void;
  onSortKeys: () => void;
  onClear: () => void;
}

export function JsonEditorPane({
  target,
  title,
  badge,
  value,
  filename,
  parsed,
  error,
  onChange,
  onFileLoad,
  onFormat,
  onMinify,
  onSortKeys,
  onClear,
}: JsonEditorPaneProps) {
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaId = `${target}-json-editor`;
  const targetLabel = target === 'baseline' ? 'Baseline' : 'Comparison';

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) onFileLoad(file);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) onFileLoad(file);
  };

  return (
    <div
      data-testid={`${target}-editor-pane`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className="flex min-h-0 flex-col rounded-md border overflow-hidden transition-colors duration-150"
      style={{
        backgroundColor: dragging ? 'var(--ms-primary-soft)' : 'var(--ms-surface)',
        borderColor: dragging
          ? 'var(--ms-primary)'
          : error
            ? 'var(--ms-danger)'
            : 'var(--ms-border)',
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleFileChange}
        className="hidden"
        aria-label={`Upload ${targetLabel} .json file`}
      />

      <JsonEditorPaneToolbar
        target={target}
        title={title}
        badge={badge}
        filename={filename}
        parsed={parsed}
        error={error}
        onBrowseFile={() => fileInputRef.current?.click()}
        onFormat={onFormat}
        onMinify={onMinify}
        onSortKeys={onSortKeys}
        onClear={onClear}
      />

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b px-3 py-1.5 text-xs font-medium"
          style={{
            backgroundColor: 'var(--ms-danger-soft)',
            borderColor: 'var(--ms-danger)',
            color: 'var(--ms-danger)',
          }}
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="ms-mono break-all">{error}</span>
        </div>
      )}

      <textarea
        id={textareaId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        rows={10}
        placeholder={`Paste ${title} payload or drop a .json file...`}
        className="ms-mono min-h-[220px] w-full flex-1 resize-y border-0 p-3 text-xs leading-relaxed focus:outline-none"
        style={{
          backgroundColor: 'var(--ms-ground)',
          color: 'var(--ms-fg)',
        }}
      />
    </div>
  );
}
