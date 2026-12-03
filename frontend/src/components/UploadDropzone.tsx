import { FileSpreadsheet, Upload } from 'lucide-react';

interface UploadDropzoneProps {
  compact: boolean;
  dragging: boolean;
  uploading: boolean;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>) => void;
  onBrowseFiles: () => void;
}

export function UploadDropzone({
  compact,
  dragging,
  uploading,
  onDragOver,
  onDragLeave,
  onDrop,
  onBrowseFiles,
}: UploadDropzoneProps) {
  if (compact) {
    return (
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed px-4 py-2.5 transition-colors duration-150"
        style={{
          backgroundColor: dragging ? 'var(--ms-primary-soft)' : 'var(--ms-surface)',
          borderColor: dragging ? 'var(--ms-primary)' : 'var(--ms-border-strong)',
        }}
      >
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
          <Upload className="h-4 w-4 shrink-0" style={{ color: 'var(--ms-primary)' }} aria-hidden="true" />
          <span>
            Drag and drop additional <span className="ms-mono">.xlsx</span> Source Files here to
            union multiple workbooks in this session.
          </span>
        </div>
        <button
          type="button"
          disabled={uploading}
          onClick={onBrowseFiles}
          className="rounded border px-2.5 py-1 text-xs font-medium cursor-pointer"
          style={{
            borderColor: 'var(--ms-border-strong)',
            backgroundColor: 'var(--ms-surface-subtle)',
            color: 'var(--ms-fg)',
          }}
        >
          {uploading ? 'Uploading…' : 'Add More Files'}
        </button>
      </div>
    );
  }

  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className="mx-auto my-auto flex w-full max-w-xl flex-col items-center justify-center rounded-md border-2 border-dashed p-10 text-center transition-colors duration-150"
      style={{
        backgroundColor: dragging ? 'var(--ms-primary-soft)' : 'var(--ms-surface)',
        borderColor: dragging ? 'var(--ms-primary)' : 'var(--ms-border-strong)',
      }}
    >
      <div
        className="mb-4 flex h-12 w-12 items-center justify-center rounded-md border"
        style={{
          backgroundColor: 'var(--ms-primary-soft)',
          borderColor: 'var(--ms-border)',
          color: 'var(--ms-primary)',
        }}
      >
        <FileSpreadsheet className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-semibold" style={{ color: 'var(--ms-fg)' }}>
        Drop .xlsx Source Files here
      </h1>
      <p className="mt-2 max-w-md text-xs leading-relaxed" style={{ color: 'var(--ms-fg-muted)' }}>
        Upload one or more <span className="ms-mono">.xlsx</span> workbooks. Select worksheets to
        include as Source Tables, lock header rows, confirm merged cells, and set Row Ignore Rules.
        Files are ephemeral and auto-purged after 24 hours.
      </p>
      <button
        type="button"
        disabled={uploading}
        onClick={onBrowseFiles}
        className="mt-5 flex items-center gap-1.5 rounded px-4 py-2 text-xs font-semibold transition-colors duration-150 disabled:opacity-50 cursor-pointer"
        style={{
          backgroundColor: 'var(--ms-primary)',
          color: 'var(--ms-primary-fg)',
        }}
      >
        <Upload className="h-4 w-4" aria-hidden="true" />
        <span>{uploading ? 'Uploading…' : 'Browse .xlsx Files'}</span>
      </button>
    </div>
  );
}
