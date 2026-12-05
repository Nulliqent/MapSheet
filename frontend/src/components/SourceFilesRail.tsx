import { AlertTriangle, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import type { FocusedSheet } from '../hooks/useUploadTablesState';
import { makeTableId } from '../hooks/useUploadTablesState';
import type { SelectedSourceTable, UploadedSourceFile } from '../types/domain';
import { countUnconfirmedMerges } from '../utils/tableCleanup';

interface SourceFilesRailProps {
  uploadedFiles: UploadedSourceFile[];
  selectedTables: SelectedSourceTable[];
  focused: FocusedSheet | null;
  uploading: boolean;
  onBrowseFiles: () => void;
  onRemoveFile: (file: UploadedSourceFile) => void;
  onToggleSheet: (file: UploadedSourceFile, sheetName: string, rowCount: number) => void;
  onFocusSheet: (file: UploadedSourceFile, sheetName: string) => void;
}

export function SourceFilesRail({
  uploadedFiles,
  selectedTables,
  focused,
  uploading,
  onBrowseFiles,
  onRemoveFile,
  onToggleSheet,
  onFocusSheet,
}: SourceFilesRailProps) {
  return (
    <aside
      className="flex w-72 shrink-0 lg:w-64 xl:w-72 flex-col border-r p-3"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2
          className="text-xs font-semibold uppercase tracking-wider"
          style={{ color: 'var(--ms-fg-muted)' }}
        >
          Source Files ({uploadedFiles.length})
        </h2>
        <button
          type="button"
          disabled={uploading}
          onClick={onBrowseFiles}
          className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors duration-150 disabled:opacity-50 cursor-pointer"
          style={{
            backgroundColor: 'var(--ms-primary-soft)',
            color: 'var(--ms-primary)',
          }}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{uploading ? 'Uploading…' : 'Add .xlsx'}</span>
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
        {uploadedFiles.length === 0 ? (
          <p
            className="rounded border border-dashed p-3 text-xs leading-relaxed"
            style={{
              borderColor: 'var(--ms-border-strong)',
              color: 'var(--ms-fg-muted)',
            }}
          >
            No Source Files uploaded yet. Drop one or more <span className="ms-mono">.xlsx</span>{' '}
            workbooks to inspect their worksheets.
          </p>
        ) : (
          uploadedFiles.map((file) => (
            <div
              key={file.upload_id}
              className="rounded border overflow-hidden"
              style={{
                backgroundColor: 'var(--ms-ground)',
                borderColor: 'var(--ms-border)',
              }}
            >
              <div
                className="flex items-center justify-between gap-2 border-b px-2.5 py-2"
                style={{
                  backgroundColor: 'var(--ms-surface-subtle)',
                  borderColor: 'var(--ms-border)',
                }}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileSpreadsheet
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--ms-primary)' }}
                    aria-hidden="true"
                  />
                  <span
                    className="truncate text-xs font-semibold"
                    title={file.filename}
                    style={{ color: 'var(--ms-fg)' }}
                  >
                    {file.filename}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveFile(file)}
                  aria-label={`Remove ${file.filename}`}
                  className="rounded p-1 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
                  style={{ color: 'var(--ms-danger)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <ul className="divide-y divide-[var(--ms-border)]">
                {file.sheets.map((sheet) => {
                  const id = makeTableId(file.upload_id, sheet.name);
                  const selectedEntry = selectedTables.find((t) => t.id === id);
                  const isChecked = Boolean(selectedEntry);
                  const isFocused =
                    focused?.upload_id === file.upload_id && focused?.sheet === sheet.name;
                  const unconfirmed = selectedEntry
                    ? countUnconfirmedMerges(selectedEntry.merged_regions, selectedEntry.merge_rules)
                    : { total: 0, vertical: 0, horizontal: 0 };

                  return (
                    <li
                      key={id}
                      className="flex items-center gap-2 px-2.5 py-1.5 transition-colors duration-150"
                      style={{
                        backgroundColor: isFocused ? 'var(--ms-primary-soft)' : 'transparent',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => onToggleSheet(file, sheet.name, sheet.row_count)}
                        aria-label={`Include ${sheet.name} from ${file.filename}`}
                        className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[var(--ms-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() => onFocusSheet(file, sheet.name)}
                        className="flex flex-1 items-center justify-between gap-2 min-w-0 text-left cursor-pointer"
                      >
                        <span
                          className="truncate text-xs font-medium"
                          style={{ color: isFocused ? 'var(--ms-primary)' : 'var(--ms-fg)' }}
                        >
                          {sheet.name}
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {unconfirmed.total > 0 && (
                            <span
                              title={`${unconfirmed.total} unconfirmed merged region(s)`}
                              className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--ms-warning-soft)',
                                color: 'var(--ms-warning)',
                              }}
                            >
                              <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                              {unconfirmed.total}
                            </span>
                          )}
                          <span
                            className="ms-mono whitespace-nowrap text-[11px]"
                            style={{ color: 'var(--ms-fg-muted)' }}
                            title={
                              selectedEntry
                                ? `Header row ${selectedEntry.header_row} · ${sheet.row_count} sheet rows`
                                : `${sheet.row_count} sheet rows`
                            }
                          >
                            {selectedEntry ? `hdr ${selectedEntry.header_row} · ` : ''}
                            {sheet.row_count} {sheet.row_count === 1 ? 'row' : 'rows'}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>

      <div
        className="mt-3 pt-2.5 border-t flex items-center justify-between text-xs"
        style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
      >
        <span>Selected Source Tables</span>
        <span className="ms-mono font-semibold" style={{ color: 'var(--ms-fg)' }}>
          {selectedTables.length}
        </span>
      </div>
    </aside>
  );
}
