import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MapFieldsStep } from '../components/MapFieldsStep';
import { apiClient } from '../api/client';
import type {
  FieldMappingRule,
  MappingProfile,
  ProfileMatchResult,
  SelectedSourceTable,
  TargetSchema,
  TransformPreviewResponse,
} from '../types/domain';
import { useState } from 'react';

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
    { path: 'product.sku', type: 'string', required: true, default: null },
    { path: 'product.price', type: 'number', required: true, default: null },
    { path: 'product.legacy_code', type: 'string', required: false, default: null },
  ],
  created_at: '2026-12-02T00:00:00Z',
  updated_at: '2026-12-02T00:00:00Z',
};

const TABLE_A: SelectedSourceTable = {
  id: 'upload-a::Catalog',
  upload_id: 'upload-a',
  filename: 'vendor_a_dec.xlsx',
  sheet: 'Catalog',
  header_row: 1,
  headers: ['SKU', 'Price', 'Warehouse'],
  total_rows: 10,
};

const PROFILE_TOP: MappingProfile = {
  id: 'profile-1',
  name: 'Vendor A Monthly',
  schema_id: 'schema-1',
  source_headers: ['SKU', 'Price', 'LegacyCode'],
  mappings: [
    {
      target_path: 'product.sku',
      source_columns: ['SKU'],
      separator: ' ',
      constant_value: null,
      use_constant: false,
      trim: true,
      casing: 'upper',
      date_format: null,
      default_value: null,
    },
    {
      target_path: 'product.price',
      source_columns: ['Price'],
      separator: ' ',
      constant_value: null,
      use_constant: false,
      trim: true,
      casing: 'none',
      date_format: null,
      default_value: null,
    },
    {
      target_path: 'product.legacy_code',
      source_columns: ['LegacyCode'],
      separator: ' ',
      constant_value: null,
      use_constant: false,
      trim: true,
      casing: 'none',
      date_format: null,
      default_value: null,
    },
  ],
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const PROFILE_SECOND: MappingProfile = {
  id: 'profile-2',
  name: 'Vendor A Fallback',
  schema_id: 'schema-1',
  source_headers: ['SKU', 'Price', 'OtherA'],
  mappings: [
    {
      target_path: 'product.sku',
      source_columns: ['SKU'],
      separator: ' ',
      constant_value: null,
      use_constant: false,
      trim: true,
      casing: 'lower',
      date_format: null,
      default_value: null,
    },
  ],
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const MATCH_RESULTS: ProfileMatchResult[] = [
  {
    profile: PROFILE_TOP,
    score: 0.6667,
    overlap_percent: 67,
    missing_columns: ['LegacyCode'],
    new_columns: ['Warehouse'],
  },
  {
    profile: PROFILE_SECOND,
    score: 0.6667,
    overlap_percent: 67,
    missing_columns: ['OtherA'],
    new_columns: ['Warehouse'],
  },
];

const EMPTY_PREVIEW: TransformPreviewResponse = {
  records: [{ product: { sku: null, price: null, legacy_code: null } }],
  total_rows: 10,
  valid_rows: 10,
  invalid_rows: 0,
  page: 1,
  page_size: 1,
  errors: [],
  field_error_summary: {},
};

function Harness() {
  const [tableMappings, setTableMappings] = useState<Record<string, FieldMappingRule[]>>({});
  return (
    <MapFieldsStep
      schema={SCHEMA}
      selectedTables={[TABLE_A]}
      tableMappings={tableMappings}
      onTableMappingsChange={setTableMappings}
      onGoToStep={() => {}}
    />
  );
}

describe('Mapping Profiles & Auto-Matching in Step 3', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.previewTransform.mockResolvedValue(EMPTY_PREVIEW);
    mockedApi.matchProfiles.mockResolvedValue(MATCH_RESULTS);
  });

  it('auto-matches profiles on load, renders overlap banner with drift pills, applies in one click, and highlights new & missing columns', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    // Auto-match banner appears for top profile
    const banner = await screen.findByTestId('profile-match-banner');
    expect(banner).toHaveTextContent(/Vendor A Monthly/i);
    expect(banner).toHaveTextContent(/67% header overlap/i);
    expect(banner).toHaveTextContent(/1 new/i);
    expect(banner).toHaveTextContent(/1 missing/i);

    // Selector lists both matching profiles
    const matchSelect = screen.getByLabelText(/select matching mapping profile/i);
    expect(matchSelect).toHaveValue('profile-1');

    // Left Source Columns rail flags newly added unmapped column "Warehouse" with amber "New" badge
    const colsRegion = screen.getByRole('region', { name: /source columns/i });
    const warehouseBadge = within(colsRegion).getByTestId('new-col-badge-Warehouse');
    expect(warehouseBadge).toHaveTextContent(/New/i);

    // One-click Apply populates field mappings
    await user.click(screen.getByRole('button', { name: /^apply$/i }));

    expect(screen.getByLabelText(/source column 1 for product\.sku/i)).toHaveValue('SKU');
    expect(screen.getByLabelText(/casing for product\.sku/i)).toHaveValue('upper');
    expect(screen.getByLabelText(/source column 1 for product\.price/i)).toHaveValue('Price');

    // Missing mapped column "LegacyCode" is flagged clearly in warning state on product.legacy_code row
    const legacyRow = screen.getByTestId('mapping-row-product.legacy_code');
    expect(within(legacyRow).getByTestId('missing-col-warning-product.legacy_code')).toHaveTextContent(
      /LegacyCode/i,
    );
  });

  it('saves a new Mapping Profile and updates an applied Mapping Profile', async () => {
    const user = userEvent.setup();

    const savedProfile: MappingProfile = {
      id: 'profile-new',
      name: 'December Catalog',
      schema_id: 'schema-1',
      source_headers: TABLE_A.headers,
      mappings: [],
      created_at: '2026-12-02T01:00:00Z',
      updated_at: '2026-12-02T01:00:00Z',
    };
    const updatedProfile: MappingProfile = {
      ...savedProfile,
      name: 'December Catalog v2',
    };

    mockedApi.matchProfiles.mockResolvedValueOnce([]).mockResolvedValue([
      {
        profile: savedProfile,
        score: 1,
        overlap_percent: 100,
        missing_columns: [],
        new_columns: [],
      },
    ]);
    mockedApi.createProfile.mockResolvedValue(savedProfile);
    mockedApi.updateProfile.mockResolvedValue(updatedProfile);

    render(<Harness />);

    await waitFor(() => {
      expect(mockedApi.matchProfiles).toHaveBeenCalledWith('schema-1', TABLE_A.headers);
    });

    // Map SKU before saving
    await user.selectOptions(screen.getByLabelText(/source column 1 for product\.sku/i), 'SKU');

    // Save as new profile
    const nameInput = screen.getByLabelText(/mapping profile name/i);
    await user.type(nameInput, 'December Catalog');
    await user.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(() => {
      expect(mockedApi.createProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'December Catalog',
          schema_id: 'schema-1',
          source_headers: ['SKU', 'Price', 'Warehouse'],
        }),
      );
    });

    // Update the now-active profile
    await user.clear(nameInput);
    await user.type(nameInput, 'December Catalog v2');
    await user.click(screen.getByRole('button', { name: /update profile/i }));

    await waitFor(() => {
      expect(mockedApi.updateProfile).toHaveBeenCalledWith(
        'profile-new',
        expect.objectContaining({
          name: 'December Catalog v2',
          schema_id: 'schema-1',
          source_headers: ['SKU', 'Price', 'Warehouse'],
        }),
      );
    });
  });
});
