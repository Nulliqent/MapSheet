import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { useProfileMatchActions } from '../hooks/useProfileMatchActions';
import { useSheetPreview } from '../hooks/useSheetPreview';
import { useTargetSchemaEditor } from '../hooks/useTargetSchemaEditor';
import type { SelectedSourceTable, TargetSchema, UploadedSourceFile } from '../types/domain';
import { MAX_JSON_FILE_BYTES } from '../utils/jsonCompare';
import { applyFieldPatch, buildSchemaExportPayload } from '../utils/schemaIo';
import { buildCellPopoverState } from '../utils/tableCleanup';
import {
  createInitialTableEntry,
  MAX_XLSX_UPLOAD_BYTES,
  partitionXlsxUploads,
  resolveBatchSelection,
} from '../utils/uploadTables';

describe('Round 5 schemaIo & useTargetSchemaEditor hardening', () => {
  it('applyFieldPatch coerces default value when field type changes', () => {
    const base = { rowId: 'r1', path: 'qty', type: 'string' as const, required: false, default: '42' };
    expect(applyFieldPatch(base, { type: 'number' }).default).toBe(42);
    expect(applyFieldPatch({ ...base, default: 'TRUE' }, { type: 'boolean' }).default).toBe(true);
    expect(applyFieldPatch({ ...base, default: null }, { type: 'number' }).default).toBeNull();
  });

  it('buildSchemaExportPayload trims name, strips rowIds/empty paths, and builds slug filename', () => {
    const { payload, filename } = buildSchemaExportPayload('  My Feed v2  ', [
      { rowId: 'r1', path: ' product.sku ', type: 'string', required: true, default: null },
      { rowId: 'r2', path: '   ', type: 'string', required: false, default: null },
    ]);
    expect(filename).toBe('my-feed-v2.schema.json');
    expect(payload).toEqual({
      name: 'My Feed v2',
      fields: [{ path: 'product.sku', type: 'string', required: true, default: null }],
    });
    expect(buildSchemaExportPayload('   ', []).filename).toBe('target-schema.schema.json');
  });

  it('rejects oversized sampleJson before JSON.parse and reports RangeError depth errors', async () => {
    const parseSpy = vi.spyOn(JSON, 'parse');
    const inferSpy = vi.spyOn(apiClient, 'inferSchema');
    const { result } = renderHook(() =>
      useTargetSchemaEditor({
        schemas: [],
        selectedSchemaId: null,
        onSelectSchema: vi.fn(),
        onSchemasChanged: vi.fn(),
      }),
    );

    act(() => {
      result.current.setSampleJson('x'.repeat(MAX_JSON_FILE_BYTES + 1));
    });
    await act(async () => {
      await result.current.infer();
    });
    expect(parseSpy).not.toHaveBeenCalled();
    expect(inferSpy).not.toHaveBeenCalled();
    expect(result.current.error).toMatch(/20 MB/);

    parseSpy.mockImplementationOnce(() => {
      throw new RangeError('Maximum call stack size exceeded');
    });
    act(() => {
      result.current.setSampleJson('{"a":1}');
    });
    await act(async () => {
      await result.current.infer();
    });
    expect(inferSpy).not.toHaveBeenCalled();
    expect(result.current.error).toMatch(/nesting depth/i);

    parseSpy.mockRestore();
    inferSpy.mockRestore();
  });
});

describe('Round 5 uploadTables & useSheetPreview memoization', () => {
  it('partitionXlsxUploads separates valid, non-xlsx, and oversized files', () => {
    const ok = new File(['ok'], 'good.xlsx');
    const bad = new File(['bad'], 'bad.csv');
    const big = new File(['big'], 'big.xlsx');
    Object.defineProperty(big, 'size', { value: MAX_XLSX_UPLOAD_BYTES + 1 });

    expect(partitionXlsxUploads([ok]).errorMessage).toBeNull();
    expect(partitionXlsxUploads([ok]).valid).toHaveLength(1);
    expect(partitionXlsxUploads([ok, bad]).errorMessage).toMatch(/Only \.xlsx/);
    expect(partitionXlsxUploads([ok, big]).errorMessage).toMatch(/25 MiB/);
  });

  it('createInitialTableEntry and resolveBatchSelection append first sheets and focus the first new file', () => {
    const uploaded: UploadedSourceFile = {
      upload_id: 'u1',
      filename: 'vendor.xlsx',
      sheets: [{ name: 'Sheet1', row_count: 10 }],
    };
    const entry = createInitialTableEntry(uploaded, 'Sheet1', 10);
    expect(entry.id).toBe('u1::Sheet1');
    expect(entry.total_rows).toBe(10);

    const previews = new Map([
      ['u1::Sheet1', { upload_id: 'u1', sheet: 'Sheet1', header_row: 1, headers: ['A'], raw_rows: [], total_rows: 10 }],
    ]);
    const sel = resolveBatchSelection({ uploaded: [uploaded], existingTables: [], previews });
    expect(sel.nextTables.map((t) => t.id)).toEqual(['u1::Sheet1']);
    expect(sel.nextFocus?.sheet).toBe('Sheet1');

    const again = resolveBatchSelection({
      uploaded: [uploaded],
      existingTables: sel.nextTables,
      previews,
    });
    expect(again.nextTables).toEqual(sel.nextTables);
    expect(resolveBatchSelection({ uploaded: [uploaded], existingTables: [], previews: new Map() })).toMatchObject({
      nextTables: [],
      nextFocus: null,
      unselectedFilenames: ['vendor.xlsx'],
    });
  });

  it('useSheetPreview returns a referentially stable object across unchanged rerenders', () => {
    const selectedTablesRef = { current: [] as SelectedSourceTable[] };
    const commitSelectedTables = vi.fn();
    const onError = vi.fn();

    const { result, rerender } = renderHook(() =>
      useSheetPreview({
        uploadedFiles: [],
        selectedTables: [],
        selectedTablesRef,
        commitSelectedTables,
        onError,
      }),
    );

    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});

describe('Round 5 buildCellPopoverState & useProfileMatchActions', () => {
  it('buildCellPopoverState clamps coordinates and resolves fallback header', () => {
    const state = buildCellPopoverState({
      rect: { left: 20, bottom: 30 },
      viewport: { width: 1000, height: 800 },
      rowNumber: 5,
      colIdx: 1,
      headers: ['SKU'],
      rawValue: 'N/A',
      region: null,
    });
    expect(state).toEqual({
      rowNumber: 5,
      colIdx: 1,
      columnHeader: 'Column 2',
      rawValue: 'N/A',
      region: null,
      top: 36,
      left: 20,
    });
  });

  it('useProfileMatchActions uses narrowed schemaId for saving profiles', async () => {
    const schema: TargetSchema = {
      id: 'schema-narrow',
      name: 'Catalog',
      fields: [{ path: 'sku', type: 'string', required: true, default: null }],
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    };
    const activeTable: SelectedSourceTable = {
      id: 'u1::Sheet1',
      upload_id: 'u1',
      filename: 'vendor.xlsx',
      sheet: 'Sheet1',
      header_row: 1,
      headers: ['SKU'],
      total_rows: 1,
    };
    const createSpy = vi.spyOn(apiClient, 'createProfile').mockResolvedValueOnce({
      id: 'prof-1',
      name: 'Vendor Profile',
      schema_id: schema.id,
      source_headers: ['SKU'],
      mappings: [],
      merge_rules: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    });
    const onProfileSaved = vi.fn();

    const { result } = renderHook(() =>
      useProfileMatchActions({
        schemaId: schema.id,
        activeTable,
        currentRules: [],
        appliedProfile: null,
        profileName: 'Vendor Profile',
        onProfileNameCleared: vi.fn(),
        onProfileSaved,
        onProfileImported: vi.fn(),
        onProfileDeleted: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.saveNew();
    });

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Vendor Profile', schema_id: 'schema-narrow' }),
    );
    expect(onProfileSaved).toHaveBeenCalledTimes(1);
    createSpy.mockRestore();
  });
});
