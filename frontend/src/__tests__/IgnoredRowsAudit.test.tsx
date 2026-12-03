import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PreviewExportStep } from '../components/PreviewExportStep';
import { UploadTablesStep } from '../components/UploadTablesStep';
import { apiClient } from '../api/client';
import type {
  FieldMappingRule,
  IgnoredRowInfo,
  SelectedSourceTable,
  SheetPreview,
  TargetSchema,
  TransformPreviewRequest,
  TransformPreviewResponse,
  UploadedSourceFile,
} from '../types/domain';

vi.mock('../api/client', () => ({
  apiClient: {
    listSchemas: vi.fn(),
    createSchema: vi.fn(),
    updateSchema: vi.fn(),
    deleteSchema: vi.fn(),
    inferSchema: vi.fn(),
    uploadSourceFile: vi.fn(),
    deleteSourceFile: vi.fn(),
    previewSheet: vi.fn(),
    previewTransform: vi.fn(),
    exportTransform: vi.fn(),
    matchProfiles: vi.fn(),
  },
}));

const mockedApi = vi.mocked(apiClient);

const SCHEMA: TargetSchema = {
  id: 'schema-audit',
  name: 'Orders Audit Schema',
  fields: [
    { path: 'sku', type: 'string', required: true, default: null },
    { path: 'status', type: 'string', required: false, default: null },
    { path: 'amount', type: 'number', required: true, default: null },
  ],
  created_at: '2026-12-03T00:00:00Z',
  updated_at: '2026-12-03T00:00:00Z',
};

const MAPPINGS: FieldMappingRule[] = [
  {
    target_path: 'sku',
    source_columns: ['SKU'],
    separator: ' ',
    constant_value: null,
    use_constant: false,
    trim: false,
    casing: 'none',
    date_format: null,
    default_value: null,
  },
  {
    target_path: 'status',
    source_columns: ['Status'],
    separator: ' ',
    constant_value: null,
    use_constant: false,
    trim: false,
    casing: 'none',
    date_format: null,
    default_value: null,
  },
  {
    target_path: 'amount',
    source_columns: ['Amount'],
    separator: ' ',
    constant_value: null,
    use_constant: false,
    trim: false,
    casing: 'none',
    date_format: null,
    default_value: null,
  },
];

const INITIAL_TABLES: SelectedSourceTable[] = [
  {
    id: 'upload-us::US_Q1',
    upload_id: 'upload-us',
    filename: 'orders_us.xlsx',
    sheet: 'US_Q1',
    header_row: 1,
    headers: ['SKU', 'Status', 'Amount'],
    total_rows: 4,
    ignore_rules: {
      manual_rows: [4],
      manual_ranges: '',
      column_rules: [{ column: 'Status', value: 'Subtotal', match_empty: false }],
    },
  },
  {
    id: 'upload-eu::EU_Q1',
    upload_id: 'upload-eu',
    filename: 'orders_eu.xlsx',
    sheet: 'EU_Q1',
    header_row: 1,
    headers: ['SKU', 'Status', 'Amount'],
    total_rows: 4,
    merge_rules: {
      default_vertical: 'keep_blank',
      default_horizontal: 'ignore_row',
      column_overrides: {},
      region_overrides: {},
    },
    ignore_rules: {
      manual_rows: [],
      manual_ranges: '',
      column_rules: [],
    },
  },
];

const IGNORED_US_COL: IgnoredRowInfo = {
  table_id: 'upload-us::US_Q1',
  upload_id: 'upload-us',
  source_file: 'orders_us.xlsx',
  sheet: 'US_Q1',
  row_number: 3,
  reason_type: 'column_rule',
  reason_label: 'Column rule: Status = "Subtotal"',
  rule_column: 'Status',
  rule_value: 'Subtotal',
  raw_values: { SKU: 'US-SUB', Status: 'Subtotal', Amount: 999 },
};

const IGNORED_US_MANUAL: IgnoredRowInfo = {
  table_id: 'upload-us::US_Q1',
  upload_id: 'upload-us',
  source_file: 'orders_us.xlsx',
  sheet: 'US_Q1',
  row_number: 4,
  reason_type: 'manual',
  reason_label: 'Manual',
  rule_column: null,
  rule_value: null,
  raw_values: { SKU: 'US-NOTE', Status: 'Draft', Amount: 0 },
};

const IGNORED_EU_BANNER: IgnoredRowInfo = {
  table_id: 'upload-eu::EU_Q1',
  upload_id: 'upload-eu',
  source_file: 'orders_eu.xlsx',
  sheet: 'EU_Q1',
  row_number: 2,
  reason_type: 'horizontal_merge',
  reason_label: 'Merged banner (A2:C2)',
  rule_column: null,
  rule_value: null,
  raw_values: { SKU: 'Europe Section', Status: null, Amount: null },
};

const IGNORED_EU_BLANK: IgnoredRowInfo = {
  table_id: 'upload-eu::EU_Q1',
  upload_id: 'upload-eu',
  source_file: 'orders_eu.xlsx',
  sheet: 'EU_Q1',
  row_number: 3,
  reason_type: 'blank',
  reason_label: 'Blank row',
  rule_column: null,
  rule_value: null,
  raw_values: { SKU: null, Status: null, Amount: null },
};

function Step4Harness({ initialTables }: { initialTables: SelectedSourceTable[] }) {
  const [selectedTables, setSelectedTables] = useState<SelectedSourceTable[]>(initialTables);
  const tableMappings: Record<string, FieldMappingRule[]> = {};
  for (const t of selectedTables) {
    tableMappings[t.id] = MAPPINGS;
  }
  return (
    <PreviewExportStep
      schema={SCHEMA}
      selectedTables={selectedTables}
      tableMappings={tableMappings}
      onSelectedTablesChange={setSelectedTables}
      onGoToStep={() => {}}
    />
  );
}

describe('Ignored Rows audit tabs & live restore (#15)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.matchProfiles.mockResolvedValue([]);
  });

  it('Step 4 displays separate Ignored counter, aggregates multi-table ignored rows with source_file/sheet/row and reason badges, and updates the pane heading', async () => {
    const user = userEvent.setup();
    const response: TransformPreviewResponse = {
      records: [
        { sku: 'US-1', status: 'Active', amount: 100 },
        { sku: 'EU-BAD', status: 'Active', amount: null },
      ],
      row_meta: [
        {
          table_id: 'upload-us::US_Q1',
          upload_id: 'upload-us',
          source_file: 'orders_us.xlsx',
          sheet: 'US_Q1',
          row_number: 2,
          is_valid: true,
          errors: [],
        },
        {
          table_id: 'upload-eu::EU_Q1',
          upload_id: 'upload-eu',
          source_file: 'orders_eu.xlsx',
          sheet: 'EU_Q1',
          row_number: 4,
          is_valid: false,
          errors: [
            {
              table_id: 'upload-eu::EU_Q1',
              upload_id: 'upload-eu',
              source_file: 'orders_eu.xlsx',
              sheet: 'EU_Q1',
              row_number: 4,
              target_path: 'amount',
              message: 'Invalid number',
              raw_value: 'bad',
            },
          ],
        },
      ],
      total_rows: 2,
      valid_rows: 1,
      invalid_rows: 1,
      ignored_count: 4,
      ignored_rows: [IGNORED_US_COL, IGNORED_US_MANUAL, IGNORED_EU_BANNER, IGNORED_EU_BLANK],
      filtered_total: 2,
      page: 1,
      page_size: 25,
      errors: [],
      field_error_summary: {},
    };
    mockedApi.previewTransform.mockResolvedValue(response);

    render(<Step4Harness initialTables={INITIAL_TABLES} />);

    // Separate Valid, Invalid, and Ignored counters
    await screen.findByText(/1 valid/i);
    expect(screen.getByText(/1 invalid/i)).toBeInTheDocument();
    expect(screen.getByText(/4 ignored/i)).toBeInTheDocument();

    // Switch to Ignored rows tab
    await user.click(screen.getByRole('button', { name: /Ignored rows \(4\)/i }));

    // Left pane heading should switch from "Output Records" to "Ignored Rows"
    const ignoredSection = screen.getByRole('region', { name: /Ignored Rows table/i });
    expect(within(ignoredSection).getByRole('heading', { name: /Ignored Rows/i })).toBeInTheDocument();
    expect(within(ignoredSection).queryByRole('button', { name: /Previous page/i })).not.toBeInTheDocument();

    // Verify multi-table source_file, sheet, row_number, reason badges, and raw values
    const table = within(ignoredSection).getByRole('table');
    expect(within(table).getByText(/orders_us\.xlsx.*US_Q1 #3/)).toBeInTheDocument();
    expect(within(table).getByText('Column rule: Status = "Subtotal"')).toBeInTheDocument();
    expect(within(table).getByText(/SKU: US-SUB/)).toBeInTheDocument();

    expect(within(table).getByText(/orders_us\.xlsx.*US_Q1 #4/)).toBeInTheDocument();
    expect(within(table).getByText('Manual')).toBeInTheDocument();
    expect(within(table).getByText(/SKU: US-NOTE/)).toBeInTheDocument();

    expect(within(table).getByText(/orders_eu\.xlsx.*EU_Q1 #2/)).toBeInTheDocument();
    expect(within(table).getByText('Merged banner (A2:C2)')).toBeInTheDocument();
    expect(within(table).getByText(/SKU: Europe Section/)).toBeInTheDocument();

    expect(within(table).getByText(/orders_eu\.xlsx.*EU_Q1 #3/)).toBeInTheDocument();
    expect(within(table).getByText('Blank row')).toBeInTheDocument();
    expect(within(table).getByText('(blank row)')).toBeInTheDocument();
  });

  it('Step 4 Restore row and Remove rule immediately update active Source Table rules and refresh transform preview and counters', async () => {
    const user = userEvent.setup();

    // Dynamic mock that reflects incoming ignore_rules from PreviewExportStep
    mockedApi.previewTransform.mockImplementation(async (req: TransformPreviewRequest) => {
      const usTable = req.tables.find((t) => t.upload_id === 'upload-us');
      const hasManualRow4 = Boolean(usTable?.ignore_rules?.manual_rows.includes(4));
      const hasSubtotalRule = Boolean(
        usTable?.ignore_rules?.column_rules.some(
          (r) => r.column === 'Status' && r.value.toLowerCase() === 'subtotal',
        ),
      );

      const ignored: IgnoredRowInfo[] = [];
      const records: Record<string, unknown>[] = [{ sku: 'US-1', status: 'Active', amount: 100 }];

      if (hasSubtotalRule) {
        ignored.push(IGNORED_US_COL);
      } else {
        records.push({ sku: 'US-SUB', status: 'Subtotal', amount: 999 });
      }
      if (hasManualRow4) {
        ignored.push(IGNORED_US_MANUAL);
      } else {
        records.push({ sku: 'US-NOTE', status: 'Draft', amount: 0 });
      }

      return {
        records,
        row_meta: records.map((_rec, idx) => ({
          table_id: 'upload-us::US_Q1',
          upload_id: 'upload-us',
          source_file: 'orders_us.xlsx',
          sheet: 'US_Q1',
          row_number: idx + 2,
          is_valid: true,
          errors: [],
        })),
        total_rows: records.length,
        valid_rows: records.length,
        invalid_rows: 0,
        ignored_count: ignored.length,
        ignored_rows: ignored,
        filtered_total: records.length,
        page: 1,
        page_size: 25,
        errors: [],
        field_error_summary: {},
      };
    });

    render(<Step4Harness initialTables={[INITIAL_TABLES[0]]} />);

    const summaryBar = screen.getByRole('region', {
      name: /Validation summary and export controls/i,
    });
    await within(summaryBar).findByText(/1 valid/i);
    expect(within(summaryBar).getByText(/2 ignored/i)).toBeInTheDocument();

    // Open Ignored rows tab
    await user.click(screen.getByRole('button', { name: /Ignored rows \(2\)/i }));

    // 1. Click "Restore row" on the manually ignored row
    const restoreBtn = screen.getByRole('button', { name: /Restore row/i });
    await user.click(restoreBtn);

    await waitFor(() => {
      expect(within(summaryBar).getByText(/2 valid/i)).toBeInTheDocument();
      expect(within(summaryBar).getByText(/1 ignored/i)).toBeInTheDocument();
    });
    expect(screen.queryByText('Manual')).not.toBeInTheDocument();

    // Verify previewTransform was re-called with row 4 removed from manual_rows
    const afterRestoreReq = mockedApi.previewTransform.mock.calls.at(-1)?.[0];
    expect(afterRestoreReq?.tables[0].ignore_rules?.manual_rows).toEqual([]);

    // 2. Click "Remove rule" on the column garbage-value rule row
    const removeRuleBtn = screen.getByRole('button', { name: /Remove rule/i });
    await user.click(removeRuleBtn);

    await waitFor(() => {
      expect(within(summaryBar).getByText(/3 valid/i)).toBeInTheDocument();
      expect(within(summaryBar).getByText(/0 ignored/i)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/No rows were ignored across the selected Source Tables/i),
    ).toBeInTheDocument();

    const afterRemoveReq = mockedApi.previewTransform.mock.calls.at(-1)?.[0];
    expect(afterRemoveReq?.tables[0].ignore_rules?.column_rules).toEqual([]);
  });

  it('Step 2 Ignored Rows tab lists all four reason types with raw values and supports live Restore row and Remove rule actions', async () => {
    const user = userEvent.setup();

    const uploadedFile: UploadedSourceFile = {
      upload_id: 'upload-step2',
      filename: 'step2_audit.xlsx',
      sheets: [{ name: 'Orders', row_count: 6 }],
    };

    const sheetPreview: SheetPreview = {
      upload_id: 'upload-step2',
      sheet: 'Orders',
      header_row: 1,
      headers: ['SKU', 'Status', 'Amount'],
      raw_rows: [
        { row_number: 1, cells: ['SKU', 'Status', 'Amount'] },
        { row_number: 2, cells: ['Q1 Section Banner', null, null] },
        { row_number: 3, cells: [null, null, null] },
        { row_number: 4, cells: ['SKU-MANUAL', 'Draft', 10] },
        { row_number: 5, cells: ['SKU-SUB', 'Subtotal', 999] },
        { row_number: 6, cells: ['SKU-VALID', 'Active', 120] },
      ],
      total_rows: 5,
      total_sheet_rows: 6,
      page: 1,
      page_size: 50,
      merged_regions: [
        {
          id: 'A2:C2',
          min_row: 2,
          max_row: 2,
          min_col: 1,
          max_col: 3,
          direction: 'horizontal',
          anchor_value: 'Q1 Section Banner',
          column_header: 'SKU',
        },
      ],
    };

    mockedApi.previewSheet.mockResolvedValue(sheetPreview);

    const initialStep2Tables: SelectedSourceTable[] = [
      {
        id: 'upload-step2::Orders',
        upload_id: 'upload-step2',
        filename: 'step2_audit.xlsx',
        sheet: 'Orders',
        header_row: 1,
        headers: ['SKU', 'Status', 'Amount'],
        total_rows: 5,
        merged_regions: sheetPreview.merged_regions,
        merge_rules: {
          default_vertical: 'keep_blank',
          default_horizontal: 'ignore_row',
          column_overrides: {},
          region_overrides: {},
        },
        ignore_rules: {
          manual_rows: [4],
          manual_ranges: '',
          column_rules: [{ column: 'Status', value: 'Subtotal', match_empty: false }],
        },
      },
    ];

    function Step2Harness() {
      const [files, setFiles] = useState<UploadedSourceFile[]>([uploadedFile]);
      const [tables, setTables] = useState<SelectedSourceTable[]>(initialStep2Tables);
      return (
        <UploadTablesStep
          selectedSchemaId={SCHEMA.id}
          uploadedFiles={files}
          selectedTables={tables}
          onUploadedFilesChange={setFiles}
          onSelectedTablesChange={setTables}
        />
      );
    }

    render(<Step2Harness />);

    // Wait for sheet preview to load and switch to Step 2 Ignored Rows tab
    const ignoredTab = await screen.findByRole('tab', { name: /Ignored Rows/i });
    expect(ignoredTab).toHaveTextContent('4');
    await user.click(ignoredTab);

    // All 4 reason badges and raw values appear in the Step 2 Ignored Rows table
    const table = screen.getByRole('table');
    expect(within(table).getByText('#2')).toBeInTheDocument();
    expect(within(table).getByText('Merged banner (A2:C2)')).toBeInTheDocument();
    expect(within(table).getByText(/SKU: Q1 Section Banner/)).toBeInTheDocument();

    expect(within(table).getByText('#3')).toBeInTheDocument();
    expect(within(table).getByText('Blank row')).toBeInTheDocument();
    expect(within(table).getByText('(blank row)')).toBeInTheDocument();

    expect(within(table).getByText('#4')).toBeInTheDocument();
    expect(within(table).getByText('Manual')).toBeInTheDocument();
    expect(within(table).getByText(/SKU: SKU-MANUAL/)).toBeInTheDocument();

    expect(within(table).getByText('#5')).toBeInTheDocument();
    expect(within(table).getByText('Column rule: Status = "Subtotal"')).toBeInTheDocument();
    expect(within(table).getByText(/SKU: SKU-SUB/)).toBeInTheDocument();

    // Restore manual row #4
    await user.click(within(table).getByRole('button', { name: /Restore row/i }));
    expect(ignoredTab).toHaveTextContent('3');
    expect(within(table).queryByText('Manual')).not.toBeInTheDocument();

    // Remove column rule for row #5
    await user.click(within(table).getByRole('button', { name: /Remove rule/i }));
    expect(ignoredTab).toHaveTextContent('2');
    expect(within(table).queryByText('Column rule: Status = "Subtotal"')).not.toBeInTheDocument();

    // Switch back to Raw Grid and confirm rows 4 and 5 are no longer marked ignored
    await user.click(screen.getByRole('tab', { name: /Raw Grid/i }));
    const row4Cell = screen.getByText('SKU-MANUAL').closest('tr');
    const row5Cell = screen.getByText('SKU-SUB').closest('tr');
    expect(row4Cell).not.toHaveAttribute('data-ignored-row', 'true');
    expect(row5Cell).not.toHaveAttribute('data-ignored-row', 'true');
  });
});
