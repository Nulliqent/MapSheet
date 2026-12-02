import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiClient } from '../api/client';
import type {
  SelectedSourceTable,
  SheetPreview,
  UploadedSourceFile,
} from '../types/domain';

interface UploadTablesStepProps {
  uploadedFiles: UploadedSourceFile[];
  selectedTables: SelectedSourceTable[];
  onUploadedFilesChange: (next: UploadedSourceFile[]) => void;
  onSelectedTablesChange: (next: SelectedSourceTable[]) => void;
}

interface FocusedSheet {
  upload_id: string;
  filename: string;
  sheet: string;
}

function makeTableId(uploadId: string, sheet: string): string {
  return `${uploadId}::${sheet}`;
}

function columnLetter(index: number): string {
  let n = index;
  let label = '';
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

export function UploadTablesStep({
  uploadedFiles,
  selectedTables,
  onUploadedFilesChange,
  onSelectedTablesChange,
}: UploadTablesStepProps) {
  const initialFocus: FocusedSheet | null = (() => {
    if (selectedTables.length > 0) {
      return {
        upload_id: selectedTables[0].upload_id,
        filename: selectedTables[0].filename,
        sheet: selectedTables[0].sheet,
      };
    }
    if (uploadedFiles.length > 0 && uploadedFiles[0].sheets.length > 0) {
      return {
        upload_id: uploadedFiles[0].upload_id,
        filename: uploadedFiles[0].filename,
        sheet: uploadedFiles[0].sheets[0].name,
      };
    }
    return null;
  })();

  const [focused, setFocused] = useState<FocusedSheet | null>(initialFocus);
  const [preview, setPreview] = useState<SheetPreview | null>(null);
  const [headerRowInput, setHeaderRowInput] = useState<string>('1');
  const [uploading, setUploading] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const selectedTablesRef = useRef(selectedTables);
  selectedTablesRef.current = selectedTables;

  const loadPreview = async (
    target: FocusedSheet,
    headerRow: number,
    syncSelection?: SelectedSourceTable[],
  ) => {
    setLoadingPreview(true);
    setError(null);
    try {
      const data = await apiClient.previewSheet(target.upload_id, target.sheet, headerRow);
      setPreview(data);
      setHeaderRowInput(String(data.header_row));

      const tableId = makeTableId(target.upload_id, target.sheet);
      const currentSelected = syncSelection ?? selectedTablesRef.current;
      if (currentSelected.some((t) => t.id === tableId)) {
        const updated = currentSelected.map((t) =>
          t.id === tableId
            ? {
                ...t,
                header_row: data.header_row,
                headers: data.headers,
                total_rows: data.total_rows,
              }
            : t,
        );
        onSelectedTablesChange(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Source Table preview.');
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (!focused) {
      setPreview(null);
      return;
    }
    if (preview && preview.upload_id === focused.upload_id && preview.sheet === focused.sheet) {
      return;
    }
    const existing = selectedTablesRef.current.find(
      (t) => t.id === makeTableId(focused.upload_id, focused.sheet),
    );
    const row = existing?.header_row ?? 1;
    setHeaderRowInput(String(row));
    void loadPreview(focused, row);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused?.upload_id, focused?.sheet]);

  const handleFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setError(null);
    setNotice(null);

    const invalid = incoming.filter((f) => !f.name.toLowerCase().endsWith('.xlsx'));
    const valid = incoming.filter((f) => f.name.toLowerCase().endsWith('.xlsx'));

    if (invalid.length > 0) {
      const names = invalid.map((f) => `"${f.name}"`).join(', ');
      setError(`Only .xlsx Source Files are supported. Rejected: ${names}.`);
    }

    if (valid.length === 0) return;

    setUploading(true);
    try {
      const uploaded: UploadedSourceFile[] = [];
      for (const file of valid) {
        const res = await apiClient.uploadSourceFile(file);
        uploaded.push(res);
      }

      const nextFiles = [...uploadedFiles, ...uploaded];
      onUploadedFilesChange(nextFiles);

      let nextSelected = [...selectedTables];
      let nextFocus = focused;

      if (nextSelected.length === 0 && uploaded[0]?.sheets.length > 0) {
        const firstFile = uploaded[0];
        const firstSheet = firstFile.sheets[0];
        const table: SelectedSourceTable = {
          id: makeTableId(firstFile.upload_id, firstSheet.name),
          upload_id: firstFile.upload_id,
          filename: firstFile.filename,
          sheet: firstSheet.name,
          header_row: 1,
          headers: [],
          total_rows: firstSheet.row_count,
        };
        nextSelected = [table];
        selectedTablesRef.current = nextSelected;
        onSelectedTablesChange(nextSelected);
        nextFocus = {
          upload_id: firstFile.upload_id,
          filename: firstFile.filename,
          sheet: firstSheet.name,
        };
        setFocused(nextFocus);
      } else if (!nextFocus && uploaded[0]?.sheets.length > 0) {
        nextFocus = {
          upload_id: uploaded[0].upload_id,
          filename: uploaded[0].filename,
          sheet: uploaded[0].sheets[0].name,
        };
        setFocused(nextFocus);
      }

      setNotice(
        `Uploaded ${uploaded.length} Source File${uploaded.length === 1 ? '' : 's'}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload Source File.');
    } finally {
      setUploading(false);
    }
  };

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      void handleFiles(event.target.files);
    }
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files) {
      void handleFiles(event.dataTransfer.files);
    }
  };

  const handleToggleSheet = async (file: UploadedSourceFile, sheetName: string, rowCount: number) => {
    const id = makeTableId(file.upload_id, sheetName);
    const exists = selectedTables.some((t) => t.id === id);

    if (exists) {
      const next = selectedTables.filter((t) => t.id !== id);
      onSelectedTablesChange(next);
      return;
    }

    const isFocused = focused?.upload_id === file.upload_id && focused?.sheet === sheetName;
    const newEntry: SelectedSourceTable = {
      id,
      upload_id: file.upload_id,
      filename: file.filename,
      sheet: sheetName,
      header_row: isFocused && preview ? preview.header_row : 1,
      headers: isFocused && preview ? preview.headers : [],
      total_rows: isFocused && preview ? preview.total_rows : rowCount,
    };
    const nextSelected = [...selectedTables, newEntry];
    selectedTablesRef.current = nextSelected;
    onSelectedTablesChange(nextSelected);

    const target: FocusedSheet = {
      upload_id: file.upload_id,
      filename: file.filename,
      sheet: sheetName,
    };
    setFocused(target);
  };

  const handleFocusSheet = (file: UploadedSourceFile, sheetName: string) => {
    setFocused({
      upload_id: file.upload_id,
      filename: file.filename,
      sheet: sheetName,
    });
  };

  const handleRemoveFile = async (file: UploadedSourceFile) => {
    setError(null);
    setNotice(null);
    try {
      await apiClient.deleteSourceFile(file.upload_id);
      const nextFiles = uploadedFiles.filter((f) => f.upload_id !== file.upload_id);
      const nextSelected = selectedTables.filter((t) => t.upload_id !== file.upload_id);
      onUploadedFilesChange(nextFiles);
      onSelectedTablesChange(nextSelected);

      if (focused?.upload_id === file.upload_id) {
        if (nextSelected.length > 0) {
          setFocused({
            upload_id: nextSelected[0].upload_id,
            filename: nextSelected[0].filename,
            sheet: nextSelected[0].sheet,
          });
        } else if (nextFiles.length > 0 && nextFiles[0].sheets.length > 0) {
          setFocused({
            upload_id: nextFiles[0].upload_id,
            filename: nextFiles[0].filename,
            sheet: nextFiles[0].sheets[0].name,
          });
        } else {
          setFocused(null);
          setPreview(null);
        }
      }

      setNotice(`Removed "${file.filename}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove Source File.');
    }
  };

  const handleHeaderRowChange = (nextRow: number) => {
    if (!focused || Number.isNaN(nextRow) || nextRow < 1) return;
    setHeaderRowInput(String(nextRow));
    void loadPreview(focused, nextRow);
  };

  const maxColumns = preview
    ? Math.max(
        preview.headers.length,
        ...preview.raw_rows.map((r) => r.cells.length),
        1,
      )
    : 0;

  return (
    <div className="flex flex-1 min-h-0">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={handleFileInputChange}
        className="hidden"
        aria-label="Upload .xlsx Source Files"
      />

      {/* Left rail: Source Files & Source Tables */}
      <aside
        className="flex w-72 shrink-0 flex-col border-r p-3"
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
            onClick={() => fileInputRef.current?.click()}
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
              No Source Files uploaded yet. Drop one or more <span className="ms-mono">.xlsx</span> workbooks to inspect their worksheets.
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
                    onClick={() => handleRemoveFile(file)}
                    aria-label={`Remove ${file.filename}`}
                    className="rounded p-1 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
                    style={{ color: 'var(--ms-danger)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <ul className="divide-y" style={{ borderColor: 'var(--ms-border)' }}>
                  {file.sheets.map((sheet) => {
                    const id = makeTableId(file.upload_id, sheet.name);
                    const selectedEntry = selectedTables.find((t) => t.id === id);
                    const isChecked = Boolean(selectedEntry);
                    const isFocused =
                      focused?.upload_id === file.upload_id && focused?.sheet === sheet.name;

                    return (
                      <li
                        key={id}
                        className="flex items-center gap-2 px-2.5 py-1.5 transition-colors duration-150"
                        style={{
                          backgroundColor: isFocused
                            ? 'var(--ms-primary-soft)'
                            : 'transparent',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSheet(file, sheet.name, sheet.row_count)}
                          aria-label={`Include ${sheet.name} from ${file.filename}`}
                          className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[var(--ms-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleFocusSheet(file, sheet.name)}
                          className="flex flex-1 items-center justify-between gap-2 min-w-0 text-left cursor-pointer"
                        >
                          <span
                            className="truncate text-xs font-medium"
                            style={{
                              color: isFocused ? 'var(--ms-primary)' : 'var(--ms-fg)',
                            }}
                          >
                            {sheet.name}
                          </span>
                          <span
                            className="ms-mono shrink-0 text-[11px]"
                            style={{ color: 'var(--ms-fg-muted)' }}
                          >
                            {selectedEntry ? `R${selectedEntry.header_row} · ` : ''}
                            {sheet.row_count}r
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

      {/* Main workspace: Dropzone + Raw-Row Header Preview */}
      <main className="flex flex-1 flex-col overflow-y-auto p-6">
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--ms-danger-soft)',
                borderColor: 'var(--ms-danger)',
                color: 'var(--ms-danger)',
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--ms-success-soft)',
                borderColor: 'var(--ms-success)',
                color: 'var(--ms-success)',
              }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {uploadedFiles.length === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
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
              <p
                className="mt-2 max-w-md text-xs leading-relaxed"
                style={{ color: 'var(--ms-fg-muted)' }}
              >
                Upload one or more <span className="ms-mono">.xlsx</span> workbooks. Select worksheets to include as Source Tables and pick each table&apos;s header row. Files are ephemeral and auto-purged after 24 hours.
              </p>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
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
          ) : (
            <>
              {/* Compact drop strip for adding more Source Files */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed px-4 py-2.5 transition-colors duration-150"
                style={{
                  backgroundColor: dragging ? 'var(--ms-primary-soft)' : 'var(--ms-surface)',
                  borderColor: dragging ? 'var(--ms-primary)' : 'var(--ms-border-strong)',
                }}
              >
                <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                  <Upload className="h-4 w-4 shrink-0" style={{ color: 'var(--ms-primary)' }} aria-hidden="true" />
                  <span>
                    Drag and drop additional <span className="ms-mono">.xlsx</span> Source Files here to union multiple workbooks in this session.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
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

              {/* Raw-Row Preview & Header-Row Picker */}
              {focused && (
                <section
                  className="flex flex-col rounded-md border overflow-hidden"
                  style={{
                    backgroundColor: 'var(--ms-surface)',
                    borderColor: 'var(--ms-border)',
                  }}
                >
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
                    style={{
                      backgroundColor: 'var(--ms-surface-subtle)',
                      borderColor: 'var(--ms-border)',
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Table2 className="h-4 w-4 shrink-0" style={{ color: 'var(--ms-primary)' }} aria-hidden="true" />
                      <div className="min-w-0">
                        <h1 className="truncate text-sm font-semibold" style={{ color: 'var(--ms-fg)' }}>
                          {focused.sheet}
                          <span className="ml-2 text-xs font-normal" style={{ color: 'var(--ms-fg-muted)' }}>
                            ({focused.filename})
                          </span>
                        </h1>
                        <p className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                          Click any row below or set the 1-based header row index.
                          {preview && (
                            <span className="ms-mono ml-2">
                              {preview.total_rows} data row{preview.total_rows === 1 ? '' : 's'}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="header-row-input"
                        className="text-xs font-medium"
                        style={{ color: 'var(--ms-fg-muted)' }}
                      >
                        Header Row
                      </label>
                      <input
                        id="header-row-input"
                        type="number"
                        min={1}
                        value={headerRowInput}
                        onChange={(e) => {
                          setHeaderRowInput(e.target.value);
                          const parsed = Number.parseInt(e.target.value, 10);
                          if (!Number.isNaN(parsed) && parsed >= 1) {
                            void loadPreview(focused, parsed);
                          }
                        }}
                        className="ms-mono w-20 rounded border px-2 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--ms-ground)',
                          borderColor: 'var(--ms-border-strong)',
                          color: 'var(--ms-fg)',
                        }}
                      />
                    </div>
                  </div>

                  {/* Extracted Column Headers Strip */}
                  <div
                    className="border-b px-4 py-2.5"
                    style={{
                      backgroundColor: 'var(--ms-ground)',
                      borderColor: 'var(--ms-border)',
                    }}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--ms-fg-muted)' }}
                      >
                        Extracted Column Headers ({preview?.headers.length ?? 0})
                      </span>
                    </div>
                    <div
                      data-testid="extracted-headers"
                      className="flex flex-wrap gap-1.5"
                    >
                      {loadingPreview && !preview ? (
                        <span className="text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                          Loading preview…
                        </span>
                      ) : preview && preview.headers.length > 0 ? (
                        preview.headers.map((header, i) => (
                          <span
                            key={`${header}-${i}`}
                            className="ms-mono rounded border px-2 py-0.5 text-xs font-medium"
                            style={{
                              backgroundColor: 'var(--ms-primary-soft)',
                              borderColor: 'var(--ms-primary)',
                              color: 'var(--ms-primary)',
                            }}
                          >
                            {header}
                          </span>
                        ))
                      ) : (
                        <span
                          className="rounded px-2 py-0.5 text-xs font-medium"
                          style={{
                            backgroundColor: 'var(--ms-warning-soft)',
                            color: 'var(--ms-warning)',
                          }}
                        >
                          Selected header row has no column names. Pick a non-empty row below.
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Raw Spreadsheet Preview Grid */}
                  <div className="overflow-x-auto">
                    {preview && preview.raw_rows.length > 0 ? (
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr
                            className="border-b text-[11px] font-semibold uppercase tracking-wider"
                            style={{
                              backgroundColor: 'var(--ms-surface-subtle)',
                              borderColor: 'var(--ms-border)',
                              color: 'var(--ms-fg-muted)',
                            }}
                          >
                            <th className="w-24 border-r px-3 py-1.5" style={{ borderColor: 'var(--ms-border)' }}>
                              Row
                            </th>
                            {Array.from({ length: maxColumns }).map((_, colIdx) => (
                              <th
                                key={colIdx}
                                className="ms-mono min-w-28 border-r last:border-r-0 px-2.5 py-1.5"
                                style={{ borderColor: 'var(--ms-border)' }}
                              >
                                {columnLetter(colIdx)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {preview.raw_rows.map((row) => {
                            const isHeader = row.row_number === preview.header_row;
                            const isAboveHeader = row.row_number < preview.header_row;
                            return (
                              <tr
                                key={row.row_number}
                                data-header-row={isHeader ? 'true' : undefined}
                                className="border-b last:border-b-0 transition-colors duration-150"
                                style={{
                                  borderColor: 'var(--ms-border)',
                                  backgroundColor: isHeader
                                    ? 'var(--ms-primary-soft)'
                                    : 'transparent',
                                  opacity: isAboveHeader ? 0.55 : 1,
                                }}
                              >
                                <td
                                  className="border-r px-2 py-1"
                                  style={{ borderColor: 'var(--ms-border)' }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleHeaderRowChange(row.row_number)}
                                    aria-label={`Select row ${row.row_number} as header`}
                                    aria-pressed={isHeader}
                                    className="ms-mono flex w-full items-center justify-between gap-1 rounded px-1.5 py-0.5 text-xs font-medium cursor-pointer"
                                    style={{
                                      color: isHeader ? 'var(--ms-primary)' : 'var(--ms-fg-muted)',
                                    }}
                                  >
                                    <span>{row.row_number}</span>
                                    {isHeader && (
                                      <span
                                        className="rounded px-1 text-[10px] font-bold uppercase"
                                        style={{
                                          backgroundColor: 'var(--ms-primary)',
                                          color: 'var(--ms-primary-fg)',
                                        }}
                                      >
                                        HDR
                                      </span>
                                    )}
                                  </button>
                                </td>
                                {Array.from({ length: maxColumns }).map((_, colIdx) => {
                                  const cellVal = formatCellValue(row.cells[colIdx]);
                                  return (
                                    <td
                                      key={colIdx}
                                      onClick={() => handleHeaderRowChange(row.row_number)}
                                      className="ms-mono max-w-xs truncate border-r last:border-r-0 px-2.5 py-1.5 text-xs cursor-pointer"
                                      style={{
                                        borderColor: 'var(--ms-border)',
                                        color: cellVal
                                          ? isHeader
                                            ? 'var(--ms-primary)'
                                            : 'var(--ms-fg)'
                                          : 'var(--ms-fg-muted)',
                                        fontWeight: isHeader ? 600 : 400,
                                      }}
                                      title={cellVal}
                                    >
                                      {cellVal || '—'}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div className="p-6 text-center text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                        {loadingPreview ? 'Loading raw rows…' : 'This worksheet has no rows.'}
                      </div>
                    )}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
