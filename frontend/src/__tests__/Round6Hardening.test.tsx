import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { ProfileMatchBar } from '../components/ProfileMatchBar';
import { useProfileMatchActions } from '../hooks/useProfileMatchActions';
import { useSchemaIoActions } from '../hooks/useSchemaIoActions';
import { useUploadFileActions } from '../hooks/useUploadFileActions';
import type {
  MergeFillRules,
  SelectedSourceTable,
  SheetPreview,
  UploadedSourceFile,
} from '../types/domain';
import { MAX_JSON_FILE_BYTES } from '../utils/jsonCompare';
import { parseSampleJsonInput, validateSchemaWriteInput } from '../utils/schemaIo';
import { applyRegionOverrideToRules, createDefaultMergeRules } from '../utils/tableCleanup';
import {
  computePreviewMetrics,
  removeFileFromTables,
  syncTableWithPreview,
  toggleSheetInTables,
} from '../utils/uploadTables';

const FILE_A: UploadedSourceFile = {
  upload_id: 'u1',
  filename: 'vendor_a.xlsx',
  sheets: [
    { name: 'Sheet1', row_count: 10 },
    { name: 'Sheet2', row_count: 4 },
  ],
};

const FILE_B: UploadedSourceFile = {
  upload_id: 'u2',
  filename: 'vendor_b.xlsx',
  sheets: [{ name: 'Orders', row_count: 8 }],
};

const PREVIEW_A: SheetPreview = {
  upload_id: 'u1',
  sheet: 'Sheet1',
  header_row: 2,
  headers: ['SKU', 'Price'],
  raw_rows: [
    { row_number: 1, cells: ['Title', null] },
    { row_number: 2, cells: ['SKU', 'Price'] },
    { row_number: 3, cells: ['A-1', 12.5] },
  ],
  total_rows: 1,
  total_sheet_rows: 3,
  page: 1,
  page_size: 50,
  merged_regions: [],
};

describe('Round 6 schemaIo validation & useSchemaIoActions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validateSchemaWriteInput enforces non-empty name and paths while trimming and stripping rowId', () => {
    expect(
      validateSchemaWriteInput('   ', [
        { rowId: 'r1', path: 'sku', type: 'string', required: true, default: null },
      ]),
    ).toEqual({ payload: null, error: 'Enter a Target Schema name before saving.' });

    expect(
      validateSchemaWriteInput('Catalog', [
        { rowId: 'r1', path: '   ', type: 'string', required: false, default: null },
      ]),
    ).toEqual({ payload: null, error: 'Add at least one target field path.' });

    expect(
      validateSchemaWriteInput('  Catalog  ', [
        { rowId: 'r1', path: ' product.sku ', type: 'string', required: true, default: null },
        { rowId: 'r2', path: '', type: 'number', required: false, default: null },
      ]),
    ).toEqual({
      payload: {
        name: 'Catalog',
        fields: [{ path: 'product.sku', type: 'string', required: true, default: null }],
      },
      error: null,
    });
  });

  it('parseSampleJsonInput handles oversized text, RangeError depth, syntax error, and valid JSON', () => {
    expect(parseSampleJsonInput('x'.repeat(MAX_JSON_FILE_BYTES + 1))).toEqual({
      value: null,
      error: 'Sample JSON exceeds the 20 MB maximum size limit.',
    });

    const parseSpy = vi.spyOn(JSON, 'parse').mockImplementationOnce(() => {
      throw new RangeError('Maximum call stack size exceeded');
    });
    expect(parseSampleJsonInput('{}')).toEqual({
      value: null,
      error: 'Sample JSON exceeds parser nesting depth limit.',
    });
    parseSpy.mockRestore();

    expect(parseSampleJsonInput('{invalid')).toEqual({
      value: null,
      error: 'Sample JSON is not valid JSON. Check brackets, quotes, and commas.',
    });
    expect(parseSampleJsonInput('{"sku":"A-1"}')).toEqual({
      value: { sku: 'A-1' },
      error: null,
    });
  });

  it('useSchemaIoActions executes save and reports fallback errors through runAsyncAction', async () => {
    const createSpy = vi.spyOn(apiClient, 'createSchema').mockRejectedValueOnce('network down');
    const onSchemasChanged = vi.fn();
    const onMarkSavedNew = vi.fn();

    const { result } = renderHook(() =>
      useSchemaIoActions({
        schemas: [],
        editingId: null,
        name: 'Catalog',
        fields: [{ rowId: 'r1', path: 'sku', type: 'string', required: true, default: null }],
        sampleJson: '{}',
        onSelectSchema: vi.fn(),
        onSchemasChanged,
        onHydrateFromSchema: vi.fn(),
        onResetEditor: vi.fn(),
        onMarkSavedNew,
        onApplyInferredFields: vi.fn(),
        onApplyImportedSchema: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.save();
    });
    expect(result.current.error).toBe('Failed to save Target Schema.');
    expect(result.current.saving).toBe(false);

    createSpy.mockResolvedValueOnce({
      id: 'schema-1',
      name: 'Catalog',
      fields: [{ path: 'sku', type: 'string', required: true, default: null }],
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    });

    await act(async () => {
      await result.current.save();
    });
    expect(onMarkSavedNew).toHaveBeenCalledWith('schema-1');
    expect(onSchemasChanged).toHaveBeenCalledTimes(1);
    expect(result.current.notice).toBe('Created "Catalog".');
    expect(result.current.error).toBeNull();
  });
});

describe('Round 6 uploadTables helpers & useUploadFileActions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('toggleSheetInTables selects with preview metadata and deselects existing tables', () => {
    const added = toggleSheetInTables({
      selectedTables: [],
      file: FILE_A,
      sheetName: 'Sheet1',
      rowCount: 10,
      focused: { upload_id: 'u1', filename: 'vendor_a.xlsx', sheet: 'Sheet1' },
      preview: PREVIEW_A,
    });
    expect(added.nextTables).toHaveLength(1);
    expect(added.nextTables[0].header_row).toBe(2);
    expect(added.nextTables[0].headers).toEqual(['SKU', 'Price']);
    expect(added.nextFocus).toEqual({
      upload_id: 'u1',
      filename: 'vendor_a.xlsx',
      sheet: 'Sheet1',
    });

    const removed = toggleSheetInTables({
      selectedTables: added.nextTables,
      file: FILE_A,
      sheetName: 'Sheet1',
      rowCount: 10,
      focused: added.nextFocus,
      preview: PREVIEW_A,
    });
    expect(removed.nextTables).toEqual([]);
    expect(removed.nextFocus).toBeNull();
  });

  it('removeFileFromTables filters file/tables and resets focus when removing focused upload', () => {
    const tableA: SelectedSourceTable = {
      id: 'u1::Sheet1',
      upload_id: 'u1',
      filename: 'vendor_a.xlsx',
      sheet: 'Sheet1',
      header_row: 1,
      headers: ['SKU'],
      total_rows: 10,
    };
    const res = removeFileFromTables({
      uploadedFiles: [FILE_A, FILE_B],
      selectedTables: [tableA],
      focused: { upload_id: 'u1', filename: 'vendor_a.xlsx', sheet: 'Sheet1' },
      uploadId: 'u1',
    });
    expect(res.nextFiles).toEqual([FILE_B]);
    expect(res.nextTables).toEqual([]);
    expect(res.focusChanged).toBe(true);
    expect(res.nextFocus).toEqual({
      upload_id: 'u2',
      filename: 'vendor_b.xlsx',
      sheet: 'Orders',
    });
  });

  it('syncTableWithPreview updates matching table and returns original ref when absent', () => {
    const tableA: SelectedSourceTable = {
      id: 'u1::Sheet1',
      upload_id: 'u1',
      filename: 'vendor_a.xlsx',
      sheet: 'Sheet1',
      header_row: 1,
      headers: [],
      total_rows: 10,
    };
    const tables = [tableA];
    expect(syncTableWithPreview(tables, 'u2::Missing', PREVIEW_A)).toBe(tables);

    const synced = syncTableWithPreview(tables, 'u1::Sheet1', PREVIEW_A);
    expect(synced[0].header_row).toBe(2);
    expect(synced[0].headers).toEqual(['SKU', 'Price']);
    expect(synced[0].total_rows).toBe(1);
    expect(synced[0].merge_rules).toBeDefined();
    expect(synced[0].ignore_rules).toBeDefined();
  });

  it('computePreviewMetrics computes pagination and column counts safely', () => {
    expect(computePreviewMetrics(null, 1, 50)).toEqual({
      maxColumns: 0,
      mergedRegions: [],
      totalSheetRows: 0,
      totalPages: 1,
      pageStartRow: 0,
      pageEndRow: 0,
    });
    expect(computePreviewMetrics(PREVIEW_A, 1, 50)).toEqual({
      maxColumns: 2,
      mergedRegions: [],
      totalSheetRows: 3,
      totalPages: 1,
      pageStartRow: 1,
      pageEndRow: 3,
    });
  });

  it('useUploadFileActions removes focused file and clears preview when no files remain', async () => {
    const deleteSpy = vi.spyOn(apiClient, 'deleteSourceFile').mockResolvedValueOnce();
    const onUploadedFilesChange = vi.fn();
    const commitSelectedTables = vi.fn();
    const onFocusedChange = vi.fn();
    const onClearPreview = vi.fn();
    const onResetLoadedSheetKey = vi.fn();
    const onError = vi.fn();
    const onNotice = vi.fn();

    const { result } = renderHook(() =>
      useUploadFileActions({
        getUploadedFiles: () => [FILE_A],
        getSelectedTables: () => [
          {
            id: 'u1::Sheet1',
            upload_id: 'u1',
            filename: 'vendor_a.xlsx',
            sheet: 'Sheet1',
            header_row: 1,
            headers: ['SKU'],
            total_rows: 10,
          },
        ],
        getFocused: () => ({ upload_id: 'u1', filename: 'vendor_a.xlsx', sheet: 'Sheet1' }),
        onUploadedFilesChange,
        commitSelectedTables,
        onFocusedChange,
        onSeedFocusPreview: vi.fn(),
        onClearPreview,
        onResetLoadedSheetKey,
        onError,
        onNotice,
      }),
    );

    await act(async () => {
      await result.current.handleRemoveFile(FILE_A);
    });

    expect(deleteSpy).toHaveBeenCalledWith('u1');
    expect(onUploadedFilesChange).toHaveBeenCalledWith([]);
    expect(commitSelectedTables).toHaveBeenCalledWith([]);
    expect(onResetLoadedSheetKey).toHaveBeenCalledTimes(1);
    expect(onFocusedChange).toHaveBeenCalledWith(null);
    expect(onClearPreview).toHaveBeenCalledTimes(1);
    expect(onNotice).toHaveBeenCalledWith('Removed "vendor_a.xlsx".');
  });
});

describe('Round 6 applyRegionOverrideToRules & ProfileMatchBar schemaId', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('applyRegionOverrideToRules blocks empty and unsafe prototype keys', () => {
    const base: MergeFillRules = createDefaultMergeRules();
    expect(applyRegionOverrideToRules(base, '', 'fill')).toBe(base);
    expect(applyRegionOverrideToRules(base, '__proto__', 'fill')).toBe(base);
    expect(applyRegionOverrideToRules(base, 'constructor', 'keep_blank')).toBe(base);
    expect(applyRegionOverrideToRules(base, 'prototype', 'ignore_row')).toBe(base);

    const updated = applyRegionOverrideToRules(base, 'B2:B5', 'fill');
    expect(updated.region_overrides).toEqual({ 'B2:B5': 'fill' });
  });

  it('ProfileMatchBar accepts narrowed schemaId prop and saves profile with it', async () => {
    const createSpy = vi.spyOn(apiClient, 'createProfile').mockResolvedValueOnce({
      id: 'prof-6',
      name: 'Round 6 Profile',
      schema_id: 'schema-narrow-6',
      source_headers: ['SKU'],
      mappings: [],
      merge_rules: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    });
    const onProfileSaved = vi.fn();
    const user = userEvent.setup();

    render(
      <ProfileMatchBar
        schemaId="schema-narrow-6"
        activeTable={{
          id: 'u1::Sheet1',
          upload_id: 'u1',
          filename: 'vendor_a.xlsx',
          sheet: 'Sheet1',
          header_row: 1,
          headers: ['SKU'],
          total_rows: 10,
        }}
        currentRules={[]}
        matches={[]}
        selectedMatchId={null}
        appliedProfile={null}
        onSelectMatchId={vi.fn()}
        onApplyMatch={vi.fn()}
        onProfileSaved={onProfileSaved}
        onProfileImported={vi.fn()}
        onProfileDeleted={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText(/mapping profile name/i), 'Round 6 Profile');
    await user.click(screen.getByRole('button', { name: /save profile/i }));

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Round 6 Profile',
        schema_id: 'schema-narrow-6',
      }),
    );
    expect(onProfileSaved).toHaveBeenCalledTimes(1);
  });

  it('useProfileMatchActions uses toErrorMessage fallback for non-Error rejections', async () => {
    vi.spyOn(apiClient, 'createProfile').mockRejectedValueOnce('raw string rejection');
    const { result } = renderHook(() =>
      useProfileMatchActions({
        schemaId: 'schema-1',
        activeTable: {
          id: 'u1::Sheet1',
          upload_id: 'u1',
          filename: 'vendor_a.xlsx',
          sheet: 'Sheet1',
          header_row: 1,
          headers: ['SKU'],
          total_rows: 1,
        },
        currentRules: [],
        appliedProfile: null,
        profileName: 'Test Profile',
        onProfileNameCleared: vi.fn(),
        onProfileSaved: vi.fn(),
        onProfileImported: vi.fn(),
        onProfileDeleted: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.saveNew();
    });

    expect(result.current.error).toBe('Failed to save Mapping Profile.');
  });
});
