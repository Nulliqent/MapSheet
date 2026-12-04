import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { ProfileMatchBar } from '../components/ProfileMatchBar';
import { useSchemaIoActions } from '../hooks/useSchemaIoActions';
import { useUploadFileActions } from '../hooks/useUploadFileActions';
import type {
  MappingProfile,
  SelectedSourceTable,
  TargetSchema,
  UploadedSourceFile,
} from '../types/domain';
import {
  applyUpdatedSchema,
  formatInferredFieldsNotice,
  removeSchemaAndResolveNext,
} from '../utils/schemaIo';
import {
  computePopoverRuleInfo,
  createDefaultIgnoreRules,
  createDefaultMergeRules,
  evaluatePreviewRows,
} from '../utils/tableCleanup';

const SCHEMA_1: TargetSchema = {
  id: 's1',
  name: 'Orders',
  fields: [{ path: 'order.id', type: 'string', required: true, default: null }],
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const SCHEMA_2: TargetSchema = {
  id: 's2',
  name: 'Invoices',
  fields: [{ path: 'invoice.id', type: 'string', required: true, default: null }],
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const TABLE_1: SelectedSourceTable = {
  id: 'u1::Sheet1',
  upload_id: 'u1',
  filename: 'a.xlsx',
  sheet: 'Sheet1',
  header_row: 1,
  headers: ['SKU'],
  total_rows: 5,
};

const TABLE_2: SelectedSourceTable = {
  id: 'u2::Sheet1',
  upload_id: 'u2',
  filename: 'b.xlsx',
  sheet: 'Sheet1',
  header_row: 1,
  headers: ['SKU'],
  total_rows: 5,
};

const PROFILE_1: MappingProfile = {
  id: 'p1',
  name: 'Profile One',
  schema_id: 's1',
  source_headers: ['SKU'],
  mappings: [],
  merge_rules: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

function buildEvaluatedSampleRows() {
  const mergeRules = createDefaultMergeRules();
  mergeRules.default_horizontal = 'ignore_row';

  const ignoreRules = createDefaultIgnoreRules();
  ignoreRules.manual_rows = [4];
  ignoreRules.column_rules = [{ column: 'Status', value: 'SKIP', match_empty: false }];

  const rows = evaluatePreviewRows({
    rawRows: [
      { row_number: 1, cells: ['SKU', 'Status'] },
      { row_number: 2, cells: [null, '  '] },
      { row_number: 3, cells: ['Section Banner', null] },
      { row_number: 4, cells: ['A-1', 'OK'] },
      { row_number: 5, cells: ['A-2', 'skip'] },
      { row_number: 6, cells: ['A-3', 'OK'] },
    ],
    headerRow: 1,
    headers: ['SKU', 'Status'],
    mergedRegions: [
      {
        id: 'A3:B3',
        min_row: 3,
        max_row: 3,
        min_col: 1,
        max_col: 2,
        direction: 'horizontal',
        anchor_value: 'Section Banner',
        column_header: 'SKU',
      },
    ],
    mergeRules,
    ignoreRules,
    maxColumns: 2,
  });

  return { rows, ignoreRules };
}

function renderSchemaIoActionsHook() {
  const onSchemasChanged = vi.fn();
  const onHydrateFromSchema = vi.fn();
  const onSelectSchema = vi.fn();
  const onResetEditor = vi.fn();
  const onApplyInferredFields = vi.fn();

  const hook = renderHook(() =>
    useSchemaIoActions({
      schemas: [SCHEMA_1, SCHEMA_2],
      editingId: 's1',
      name: 'Orders v2',
      fields: [{ rowId: 'r1', path: 'order.id', type: 'string', required: true, default: null }],
      sampleJson: '{"order":{"id":"1"}}',
      onSelectSchema,
      onSchemasChanged,
      onHydrateFromSchema,
      onResetEditor,
      onMarkSavedNew: vi.fn(),
      onApplyInferredFields,
      onApplyImportedSchema: vi.fn(),
    }),
  );

  return {
    ...hook,
    onSchemasChanged,
    onHydrateFromSchema,
    onSelectSchema,
    onApplyInferredFields,
  };
}

function renderUploadFileActionsHook() {
  const onUploadedFilesChange = vi.fn();
  const commitSelectedTables = vi.fn();
  const onFocusedChange = vi.fn();
  const onError = vi.fn();
  const onNotice = vi.fn();

  const hook = renderHook(() =>
    useUploadFileActions({
      getUploadedFiles: () => [],
      getSelectedTables: () => [],
      getFocused: () => null,
      onUploadedFilesChange,
      commitSelectedTables,
      onFocusedChange,
      onSeedFocusPreview: vi.fn(),
      onClearPreview: vi.fn(),
      onResetLoadedSheetKey: vi.fn(),
      onError,
      onNotice,
    }),
  );

  return {
    ...hook,
    onUploadedFilesChange,
    commitSelectedTables,
    onFocusedChange,
    onError,
    onNotice,
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('Round 7 tableCleanup evaluatePreviewRows', () => {
  it('evaluates header, blank, horizontal merge, manual, column rule, and data rows', () => {
    const { rows } = buildEvaluatedSampleRows();

    expect(rows.map((r) => [r.row_number, r.ignored, r.reason_type])).toEqual([
      [1, false, null],
      [2, true, 'blank'],
      [3, true, 'horizontal_merge'],
      [4, true, 'manual'],
      [5, true, 'column_rule'],
      [6, false, null],
    ]);
  });
});

describe('Round 7 tableCleanup computePopoverRuleInfo', () => {
  it('computePopoverRuleInfo reports active column rule metadata', () => {
    const { rows, ignoreRules } = buildEvaluatedSampleRows();

    const activeRuleInfo = computePopoverRuleInfo({
      columnHeader: 'Status',
      colIdx: 1,
      rawValue: 'SKIP',
      headerRow: 1,
      evaluatedRows: rows,
      activeColumnRules: ignoreRules.column_rules,
    });

    expect(activeRuleInfo).toEqual({
      candidateRule: { column: 'Status', value: 'SKIP', match_empty: false },
      isActive: true,
      matchingCount: 1,
      displayValue: '"SKIP"',
    });
  });

  it('computePopoverRuleInfo reports empty cell candidate rule metadata', () => {
    const { rows, ignoreRules } = buildEvaluatedSampleRows();

    const emptyRuleInfo = computePopoverRuleInfo({
      columnHeader: 'Status',
      colIdx: 1,
      rawValue: '   ',
      headerRow: 1,
      evaluatedRows: rows,
      activeColumnRules: ignoreRules.column_rules,
    });

    expect(emptyRuleInfo).toEqual({
      candidateRule: { column: 'Status', value: '', match_empty: true },
      isActive: false,
      matchingCount: 2,
      displayValue: '(empty)',
    });
  });
});

describe('Round 7 schemaIo helpers', () => {
  it('applyUpdatedSchema, removeSchemaAndResolveNext, and formatInferredFieldsNotice work cleanly', () => {
    const updatedS2: TargetSchema = { ...SCHEMA_2, name: 'Invoices v2' };
    expect(applyUpdatedSchema([SCHEMA_1, SCHEMA_2], updatedS2)).toEqual([SCHEMA_1, updatedS2]);

    expect(removeSchemaAndResolveNext([SCHEMA_1, SCHEMA_2], 's1')).toEqual({
      nextSchemas: [SCHEMA_2],
      nextSelected: SCHEMA_2,
      nextSelectedId: 's2',
    });
    expect(removeSchemaAndResolveNext([SCHEMA_1], 's1')).toEqual({
      nextSchemas: [],
      nextSelected: null,
      nextSelectedId: null,
    });

    expect(formatInferredFieldsNotice(0)).toBe('Inferred 0 fields from sample JSON.');
    expect(formatInferredFieldsNotice(1)).toBe('Inferred 1 field from sample JSON.');
    expect(formatInferredFieldsNotice(3)).toBe('Inferred 3 fields from sample JSON.');
  });
});

describe('Round 7 useSchemaIoActions', () => {
  it('useSchemaIoActions saves schema updates via applyUpdatedSchema', async () => {
    const updatedSchema: TargetSchema = { ...SCHEMA_1, name: 'Orders v2' };
    vi.spyOn(apiClient, 'updateSchema').mockResolvedValueOnce(updatedSchema);
    const { result, onSchemasChanged } = renderSchemaIoActionsHook();

    await act(async () => {
      await result.current.save();
    });

    expect(onSchemasChanged).toHaveBeenCalledWith([updatedSchema, SCHEMA_2], 's1');
    expect(result.current.notice).toBe('Saved "Orders v2".');
  });

  it('useSchemaIoActions deletes a schema and selects the next schema', async () => {
    vi.spyOn(apiClient, 'deleteSchema').mockResolvedValueOnce();
    const { result, onSchemasChanged, onHydrateFromSchema, onSelectSchema } =
      renderSchemaIoActionsHook();

    await act(async () => {
      await result.current.remove('s1');
    });

    expect(onSchemasChanged).toHaveBeenCalledWith([SCHEMA_2], 's2');
    expect(onHydrateFromSchema).toHaveBeenCalledWith(SCHEMA_2);
    expect(onSelectSchema).toHaveBeenCalledWith('s2');
    expect(result.current.notice).toBe('Target Schema deleted.');
  });

  it('useSchemaIoActions infers fields and formats the notice', async () => {
    vi.spyOn(apiClient, 'inferSchema').mockResolvedValueOnce({
      fields: [{ path: 'order.id', type: 'string', required: false, default: null }],
    });
    const { result, onApplyInferredFields } = renderSchemaIoActionsHook();

    await act(async () => {
      await result.current.infer();
    });

    expect(onApplyInferredFields).toHaveBeenCalledTimes(1);
    expect(result.current.notice).toBe('Inferred 1 field from sample JSON.');
  });
});

describe('Round 7 useUploadFileActions', () => {
  it('useUploadFileActions uploads valid files and preserves mixed-batch rejection errors', async () => {
    const uploadedFile: UploadedSourceFile = {
      upload_id: 'u-new',
      filename: 'good.xlsx',
      sheets: [{ name: 'Data', row_count: 12 }],
    };
    vi.spyOn(apiClient, 'uploadSourceFile').mockResolvedValueOnce(uploadedFile);
    vi.spyOn(apiClient, 'previewSheet').mockResolvedValueOnce({
      upload_id: 'u-new',
      sheet: 'Data',
      header_row: 1,
      headers: ['A'],
      raw_rows: [],
      total_rows: 12,
    });
    const { result, onUploadedFilesChange, commitSelectedTables, onFocusedChange, onError, onNotice } =
      renderUploadFileActionsHook();

    const badFile = new File(['a'], 'bad.csv', { type: 'text/csv' });
    const goodFile = new File(['b'], 'good.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    await act(async () => {
      await result.current.handleFiles([badFile, goodFile]);
    });

    expect(onError).toHaveBeenCalledWith('Only .xlsx Source Files are supported. Rejected: "bad.csv".');
    expect(onError).not.toHaveBeenLastCalledWith(null);
    expect(onUploadedFilesChange).toHaveBeenCalledWith([uploadedFile]);
    expect(commitSelectedTables).toHaveBeenCalledTimes(1);
    expect(onFocusedChange).toHaveBeenCalledWith({
      upload_id: 'u-new',
      filename: 'good.xlsx',
      sheet: 'Data',
    });
    expect(onNotice).toHaveBeenCalledWith('Uploaded 1 Source File.');
  });

  it('useUploadFileActions reports upload failures and clears uploading state', async () => {
    vi.spyOn(apiClient, 'uploadSourceFile').mockRejectedValueOnce('upload timeout');
    const { result, onError } = renderUploadFileActionsHook();
    const goodFile = new File(['b'], 'good.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    await act(async () => {
      await result.current.handleFiles([goodFile]);
    });

    expect(onError).toHaveBeenLastCalledWith('Failed to upload Source File.');
    expect(result.current.uploading).toBe(false);
  });
});

describe('Round 7 ProfileMatchBar syncKey guard', () => {
  it('ProfileMatchBar only resets profileName and messages when syncKey changes', async () => {
    const user = userEvent.setup();
    const props = {
      schemaId: 's1',
      activeTable: TABLE_1,
      currentRules: [],
      matches: [],
      selectedMatchId: null,
      appliedProfile: null as MappingProfile | null,
      onSelectMatchId: vi.fn(),
      onApplyMatch: vi.fn(),
      onProfileSaved: vi.fn(),
      onProfileImported: vi.fn(),
      onProfileDeleted: vi.fn(),
    };

    const { rerender } = render(<ProfileMatchBar {...props} />);

    const input = screen.getByLabelText(/mapping profile name/i);
    await user.click(screen.getByRole('button', { name: /save profile/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/enter a mapping profile name/i);

    await user.type(input, 'Draft Name');

    // Unrelated prop re-render (same syncKey) keeps typed input and alert intact
    rerender(<ProfileMatchBar {...props} currentRules={[]} />);
    expect(input).toHaveValue('Draft Name');
    expect(screen.getByRole('alert')).toHaveTextContent(/enter a mapping profile name/i);

    // Switching activeTable changes syncKey -> resets profileName and clears alert
    rerender(<ProfileMatchBar {...props} activeTable={TABLE_2} appliedProfile={PROFILE_1} />);
    expect(input).toHaveValue('Profile One');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
