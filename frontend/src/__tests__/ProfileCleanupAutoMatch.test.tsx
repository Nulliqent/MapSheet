import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { apiClient } from '../api/client';
import type {
  MappingProfile,
  ProfileMatchResult,
  SheetPreview,
  TargetSchema,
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
    listProfiles: vi.fn(),
    getProfile: vi.fn(),
    createProfile: vi.fn(),
    updateProfile: vi.fn(),
    deleteProfile: vi.fn(),
    matchProfiles: vi.fn(),
  },
}));

const mockedApi = vi.mocked(apiClient);

const SCHEMA: TargetSchema = {
  id: 'schema-1',
  name: 'Product Catalog',
  fields: [
    { path: 'product.category', type: 'string', required: true, default: null },
    { path: 'product.sku', type: 'string', required: true, default: null },
    { path: 'product.status', type: 'string', required: false, default: null },
  ],
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const SAVED_PROFILE: MappingProfile = {
  id: 'profile-q4',
  name: 'Vendor Q4 Profile',
  schema_id: 'schema-1',
  source_headers: ['Category', 'SKU', 'Status'],
  mappings: [],
  column_ignore_rules: [
    { column: 'Status', value: 'Discontinued', match_empty: false },
  ],
  merge_rules: {
    default_vertical: 'fill',
    default_horizontal: 'ignore_row',
    column_overrides: {},
    region_overrides: {},
  },
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const MATCH_RESULT: ProfileMatchResult = {
  profile: SAVED_PROFILE,
  score: 1.0,
  overlap_percent: 100,
  missing_columns: [],
  new_columns: [],
};

const UPLOAD_SINGLE: UploadedSourceFile = {
  upload_id: 'upload-1',
  filename: 'vendor_q4.xlsx',
  sheets: [{ name: 'Catalog', row_count: 5 }],
};

const PREVIEW_WITH_MERGE_AND_GARBAGE: SheetPreview = {
  upload_id: 'upload-1',
  sheet: 'Catalog',
  header_row: 1,
  headers: ['Category', 'SKU', 'Status'],
  total_rows: 4,
  total_sheet_rows: 5,
  page: 1,
  page_size: 50,
  merged_regions: [
    {
      id: 'A2:A4',
      min_row: 2,
      max_row: 4,
      min_col: 1,
      max_col: 1,
      direction: 'vertical',
      anchor_value: 'Audio',
      column_header: 'Category',
    },
  ],
  raw_rows: [
    { row_number: 1, cells: ['Category', 'SKU', 'Status'] },
    { row_number: 2, cells: ['Audio', 'SKU-1', 'Active'] },
    { row_number: 3, cells: [null, 'SKU-2', 'Discontinued'] },
    { row_number: 4, cells: [null, 'SKU-3', 'discontinued '] },
    { row_number: 5, cells: ['Video', 'SKU-4', 'Active'] },
  ],
};

describe('Step 2 Mapping Profile auto-match for cleanup rules (#16)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.listSchemas.mockResolvedValue([SCHEMA]);
    mockedApi.uploadSourceFile.mockResolvedValue(UPLOAD_SINGLE);
    mockedApi.previewSheet.mockResolvedValue(PREVIEW_WITH_MERGE_AND_GARBAGE);
    mockedApi.matchProfiles.mockResolvedValue([MATCH_RESULT]);
  });

  it('auto-applies saved column ignore rules with visible notice & live ignored-row count, and pre-selects saved Merge Fill Rules for one-click confirmation', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Navigate to Step 2
    await screen.findByText('Product Catalog');
    await user.click(screen.getByRole('button', { name: /2\.\s*Upload & Tables/i }));

    // Upload Source File
    const fileInput = screen.getByLabelText(/upload \.xlsx source files/i);
    const file = new File(['xlsx'], 'vendor_q4.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await user.upload(fileInput, file);

    // Wait for auto-match notice showing rule count AND live ignored-row count
    const profileNotice = await screen.findByTestId('profile-cleanup-notice');
    expect(profileNotice).toHaveTextContent(/1 saved column ignore rule/i);
    expect(profileNotice).toHaveTextContent(/Vendor Q4 Profile/i);
    expect(profileNotice).toHaveTextContent(/2 rows ignored/i);

    // Next Step is still gated until saved Merge Fill Rules are confirmed
    const nextStepBtn = screen.getByRole('button', { name: /next step/i });
    expect(nextStepBtn).toBeDisabled();

    // One-click confirmation button from matched profile is displayed in MergeConfirmationBanner
    const confirmProfileBtn = screen.getByRole('button', {
      name: /confirm from .*Vendor Q4 Profile/i,
    });
    await user.click(confirmProfileBtn);

    // Confirmation unlocks Next Step and fills the vertical merged cells
    await waitFor(() => {
      expect(nextStepBtn).toBeEnabled();
    });
    const banner = screen.getByTestId('merge-confirmation-banner');
    expect(banner).toHaveTextContent(/Merge Fill Rules confirmed/i);
    expect(screen.getAllByText('Audio').length).toBeGreaterThanOrEqual(3);

    // Removing the auto-applied rule chip updates the live ignored-row count in the notice
    const removeChipBtn = screen.getByRole('button', {
      name: /remove ignore rule status = "discontinued"/i,
    });
    await user.click(removeChipBtn);

    await waitFor(() => {
      expect(screen.getByTestId('profile-cleanup-notice')).toHaveTextContent(/0 rows ignored/i);
    });
  });

  it('does not prematurely mark auto-match as applied when focusing an unselected sheet before selecting it', async () => {
    const user = userEvent.setup();
    const multiSheetUpload: UploadedSourceFile = {
      upload_id: 'upload-2',
      filename: 'multi_sheet.xlsx',
      sheets: [
        { name: 'Summary', row_count: 2 },
        { name: 'Catalog', row_count: 5 },
      ],
    };
    const summaryPreview: SheetPreview = {
      upload_id: 'upload-2',
      sheet: 'Summary',
      header_row: 1,
      headers: ['Metric', 'Value'],
      total_rows: 1,
      total_sheet_rows: 2,
      page: 1,
      page_size: 50,
      merged_regions: [],
      raw_rows: [
        { row_number: 1, cells: ['Metric', 'Value'] },
        { row_number: 2, cells: ['Total', 42] },
      ],
    };

    mockedApi.uploadSourceFile.mockResolvedValue(multiSheetUpload);
    mockedApi.previewSheet.mockImplementation(async (_uploadId, sheet) =>
      sheet === 'Summary'
        ? summaryPreview
        : { ...PREVIEW_WITH_MERGE_AND_GARBAGE, upload_id: 'upload-2', merged_regions: [] },
    );
    mockedApi.matchProfiles.mockImplementation(async (_schemaId, headers) =>
      headers.includes('Status') ? [MATCH_RESULT] : [],
    );

    render(<App />);
    await screen.findByText('Product Catalog');
    await user.click(screen.getByRole('button', { name: /2\.\s*Upload & Tables/i }));

    const fileInput = screen.getByLabelText(/upload \.xlsx source files/i);
    const file = new File(['xlsx'], 'multi_sheet.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await user.upload(fileInput, file);

    // Wait for initial Summary sheet to load
    await screen.findByText('Total');

    // Focus the unselected Catalog sheet without checking its checkbox
    await user.click(screen.getByRole('button', { name: /Catalog/i }));
    await screen.findByText('SKU-1');

    // Because Catalog is not selected yet, no auto-applied notice should appear yet
    expect(screen.queryByTestId('profile-cleanup-notice')).not.toBeInTheDocument();

    // Now select Catalog via its checkbox — saved rules must auto-apply now!
    const catalogCheckbox = screen.getByLabelText(/include catalog from multi_sheet\.xlsx/i);
    await user.click(catalogCheckbox);

    const profileNotice = await screen.findByTestId('profile-cleanup-notice');
    expect(profileNotice).toHaveTextContent(/1 saved column ignore rule/i);
    expect(profileNotice).toHaveTextContent(/2 rows ignored/i);
  });
});
