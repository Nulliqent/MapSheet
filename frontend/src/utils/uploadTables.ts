import type {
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

export function resolvePostUploadSelection(
  uploaded: UploadedSourceFile[],
  hasSelectedTables: boolean,
  hasFocusedSheet: boolean,
): { initialTable: SelectedSourceTable | null; nextFocus: FocusedSheet | null } {
  const firstFile = uploaded[0];
  const firstSheet = firstFile?.sheets[0];
  if (!firstFile || !firstSheet) {
    return { initialTable: null, nextFocus: null };
  }
  const focus: FocusedSheet = {
    upload_id: firstFile.upload_id,
    filename: firstFile.filename,
    sheet: firstSheet.name,
  };
  if (!hasSelectedTables) {
    return {
      initialTable: createInitialTableEntry(firstFile, firstSheet.name, firstSheet.row_count),
      nextFocus: focus,
    };
  }
  return {
    initialTable: null,
    nextFocus: hasFocusedSheet ? null : focus,
  };
}
