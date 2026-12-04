import type {
  MergedRegion,
  SelectedSourceTable,
  SheetPreview,
  UploadedSourceFile,
} from '../types/domain';
import { createDefaultIgnoreRules, createDefaultMergeRules } from './tableCleanup';

export interface FocusedSheet {
  upload_id: string;
  filename: string;
  sheet: string;
}

export const MAX_XLSX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function makeTableId(uploadId: string, sheet: string): string {
  return `${uploadId}::${sheet}`;
}

export function getInitialFocus(
  selectedTables: SelectedSourceTable[],
  uploadedFiles: UploadedSourceFile[],
): FocusedSheet | null {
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
}

function isXlsxFile(file: File): boolean {
  return file.name.toLowerCase().endsWith('.xlsx');
}

export function partitionXlsxUploads(
  incoming: File[],
  maxBytes = MAX_XLSX_UPLOAD_BYTES,
): { valid: File[]; errorMessage: string | null } {
  const invalid = incoming.filter((f) => !isXlsxFile(f));
  const oversized = incoming.filter((f) => isXlsxFile(f) && f.size > maxBytes);
  const valid = incoming.filter((f) => isXlsxFile(f) && f.size <= maxBytes);

  if (invalid.length > 0) {
    const names = invalid.map((f) => `"${f.name}"`).join(', ');
    return { valid, errorMessage: `Only .xlsx Source Files are supported. Rejected: ${names}.` };
  }
  if (oversized.length > 0) {
    const names = oversized.map((f) => `"${f.name}"`).join(', ');
    return { valid, errorMessage: `Source Files must be 25 MiB or smaller. Rejected: ${names}.` };
  }
  return { valid, errorMessage: null };
}

export function createInitialTableEntry(
  file: UploadedSourceFile,
  sheetName: string,
  rowCount: number,
  preview: SheetPreview | null = null,
  isFocused = false,
): SelectedSourceTable {
  const usePreview = isFocused && preview !== null;
  return {
    id: makeTableId(file.upload_id, sheetName),
    upload_id: file.upload_id,
    filename: file.filename,
    sheet: sheetName,
    header_row: usePreview ? preview.header_row : 1,
    headers: usePreview ? preview.headers : [],
    total_rows: usePreview ? preview.total_rows : rowCount,
    merged_regions: usePreview ? preview.merged_regions ?? [] : [],
    merge_rules: createDefaultMergeRules(),
    ignore_rules: createDefaultIgnoreRules(),
  };
}

export interface BatchSelectionInput {
  uploaded: UploadedSourceFile[];
  existingTables: SelectedSourceTable[];
  /** Previews fetched at upload time for every auto-selected sheet, keyed by table id. */
  previews: ReadonlyMap<string, SheetPreview>;
}

export interface BatchSelectionResult {
  nextTables: SelectedSourceTable[];
  nextFocus: FocusedSheet | null;
  /** Filenames whose first Source Table could not be auto-selected because its preview was unavailable. */
  unselectedFilenames: string[];
}

/** Uploaded files that contribute an auto-selected first sheet, in upload order (first = focus preference). */
export function getAutoSelectCandidates(uploaded: UploadedSourceFile[]): UploadedSourceFile[] {
  return uploaded.filter((f) => f.sheets.length > 0);
}

/**
 * Appends the first sheet of every newly uploaded Source File to the existing selection
 * (never touching existing entries) and focuses the first newly selected file's first sheet.
 * A sheet is only auto-selected once its preview (and so its merged regions) is known, so
 * Merge Fill Rule confirmation can never be bypassed by an unhydrated table.
 */
export function resolveBatchSelection({
  uploaded,
  existingTables,
  previews,
}: BatchSelectionInput): BatchSelectionResult {
  const nextTables = [...existingTables];
  const unselectedFilenames: string[] = [];
  let nextFocus: FocusedSheet | null = null;
  for (const file of getAutoSelectCandidates(uploaded)) {
    const sheet = file.sheets[0];
    const id = makeTableId(file.upload_id, sheet.name);
    if (nextTables.some((t) => t.id === id)) continue;
    const preview = previews.get(id);
    if (!preview) {
      unselectedFilenames.push(file.filename);
      continue;
    }
    nextTables.push(createInitialTableEntry(file, sheet.name, sheet.row_count, preview, true));
    nextFocus ??= { upload_id: file.upload_id, filename: file.filename, sheet: sheet.name };
  }
  return { nextTables, nextFocus, unselectedFilenames };
}

export interface ToggleSheetInTablesInput {
  selectedTables: SelectedSourceTable[];
  file: UploadedSourceFile;
  sheetName: string;
  rowCount: number;
  focused: FocusedSheet | null;
  preview: SheetPreview | null;
}

export function toggleSheetInTables({
  selectedTables,
  file,
  sheetName,
  rowCount,
  focused,
  preview,
}: ToggleSheetInTablesInput): { nextTables: SelectedSourceTable[]; nextFocus: FocusedSheet | null } {
  const id = makeTableId(file.upload_id, sheetName);
  if (selectedTables.some((t) => t.id === id)) {
    return {
      nextTables: selectedTables.filter((t) => t.id !== id),
      nextFocus: null,
    };
  }
  const isFocused = focused?.upload_id === file.upload_id && focused?.sheet === sheetName;
  const newEntry = createInitialTableEntry(file, sheetName, rowCount, preview, isFocused);
  return {
    nextTables: [...selectedTables, newEntry],
    nextFocus: {
      upload_id: file.upload_id,
      filename: file.filename,
      sheet: sheetName,
    },
  };
}

export interface RemoveFileFromTablesInput {
  uploadedFiles: UploadedSourceFile[];
  selectedTables: SelectedSourceTable[];
  focused: FocusedSheet | null;
  uploadId: string;
}

export function removeFileFromTables({
  uploadedFiles,
  selectedTables,
  focused,
  uploadId,
}: RemoveFileFromTablesInput): {
  nextFiles: UploadedSourceFile[];
  nextTables: SelectedSourceTable[];
  focusChanged: boolean;
  nextFocus: FocusedSheet | null;
} {
  const nextFiles = uploadedFiles.filter((f) => f.upload_id !== uploadId);
  const nextTables = selectedTables.filter((t) => t.upload_id !== uploadId);
  const focusChanged = focused?.upload_id === uploadId;
  return {
    nextFiles,
    nextTables,
    focusChanged,
    nextFocus: focusChanged ? getInitialFocus(nextTables, nextFiles) : focused,
  };
}

export function syncTableWithPreview(
  tables: SelectedSourceTable[],
  tableId: string,
  data: SheetPreview,
): SelectedSourceTable[] {
  if (!tables.some((t) => t.id === tableId)) return tables;
  return tables.map((t) =>
    t.id === tableId
      ? {
          ...t,
          header_row: data.header_row,
          headers: data.headers,
          total_rows: data.total_rows,
          merged_regions: data.merged_regions ?? [],
          merge_rules: t.merge_rules ?? createDefaultMergeRules(),
          ignore_rules: t.ignore_rules ?? createDefaultIgnoreRules(),
        }
      : t,
  );
}

export function computePreviewMetrics(
  preview: SheetPreview | null,
  page: number,
  pageSize: number,
) {
  if (!preview) {
    return {
      maxColumns: 0,
      mergedRegions: [] as MergedRegion[],
      totalSheetRows: 0,
      totalPages: 1,
      pageStartRow: 0,
      pageEndRow: 0,
    };
  }
  const maxColumns = Math.max(
    preview.headers.length,
    ...preview.raw_rows.map((r) => r.cells.length),
    1,
  );
  const mergedRegions = preview.merged_regions ?? [];
  const totalSheetRows = preview.total_sheet_rows ?? preview.raw_rows.length;
  const totalPages = Math.max(1, Math.ceil(totalSheetRows / pageSize));
  const pageStartRow = totalSheetRows === 0 ? 0 : (page - 1) * pageSize + 1;
  const pageEndRow = Math.min(totalSheetRows, page * pageSize);
  return {
    maxColumns,
    mergedRegions,
    totalSheetRows,
    totalPages,
    pageStartRow,
    pageEndRow,
  };
}
