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

  it('persists active Source Table column_ignore_rules and merge_rules on Save and Update without persisting manual row ignores', async () => {
    const user = userEvent.setup();
    const tableWithCleanup: SelectedSourceTable = {
      ...TABLE_A,
      ignore_rules: {
        manual_rows: [2, 5],
        manual_ranges: '7-9',
        column_rules: [
          { column: 'Status', value: 'Discontinued', match_empty: false },
          { column: 'SKU', value: '', match_empty: true },
        ],
      },
      merge_rules: {
        default_vertical: 'fill',
        default_horizontal: 'ignore_row',
        column_overrides: { Notes: 'keep_blank' },
        region_overrides: { 'A3:A5': 'fill' },
      },
    };

    const savedProfile: MappingProfile = {
      id: 'profile-cleanup-1',
      name: 'Vendor Cleanup',
      schema_id: 'schema-1',
      source_headers: tableWithCleanup.headers,
      mappings: [],
      column_ignore_rules: tableWithCleanup.ignore_rules!.column_rules,
      merge_rules: tableWithCleanup.merge_rules,
      created_at: '2026-12-02T01:00:00Z',
      updated_at: '2026-12-02T01:00:00Z',
    };

    mockedApi.matchProfiles.mockResolvedValue([]);
    mockedApi.createProfile.mockResolvedValue(savedProfile);
    mockedApi.updateProfile.mockResolvedValue({ ...savedProfile, name: 'Vendor Cleanup v2' });

    function CleanupHarness() {
      const [tableMappings, setTableMappings] = useState<Record<string, FieldMappingRule[]>>({});
      return (
        <MapFieldsStep
          schema={SCHEMA}
          selectedTables={[tableWithCleanup]}
          tableMappings={tableMappings}
          onTableMappingsChange={setTableMappings}
          onGoToStep={() => {}}
        />
      );
    }

    render(<CleanupHarness />);

    await waitFor(() => {
      expect(mockedApi.matchProfiles).toHaveBeenCalled();
    });

    const nameInput = screen.getByLabelText(/mapping profile name/i);
    await user.type(nameInput, 'Vendor Cleanup');
    await user.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(() => {
      expect(mockedApi.createProfile).toHaveBeenCalledTimes(1);
    });
    const createArg = mockedApi.createProfile.mock.calls[0][0];
    expect(createArg.column_ignore_rules).toEqual(tableWithCleanup.ignore_rules!.column_rules);
    expect(createArg.merge_rules).toEqual(tableWithCleanup.merge_rules);
    expect(createArg).not.toHaveProperty('manual_rows');
    expect(createArg).not.toHaveProperty('manual_ranges');
    expect(createArg).not.toHaveProperty('ignore_rules');

    await user.clear(nameInput);
    await user.type(nameInput, 'Vendor Cleanup v2');
    await user.click(screen.getByRole('button', { name: /update profile/i }));

    await waitFor(() => {
      expect(mockedApi.updateProfile).toHaveBeenCalledTimes(1);
    });
    const updateArg = mockedApi.updateProfile.mock.calls[0][1];
    expect(updateArg.column_ignore_rules).toEqual(tableWithCleanup.ignore_rules!.column_rules);
    expect(updateArg.merge_rules).toEqual(tableWithCleanup.merge_rules);
    expect(updateArg).not.toHaveProperty('manual_rows');
    expect(updateArg).not.toHaveProperty('manual_ranges');
  });

  it('preserves column_ignore_rules and merge_rules when exporting and importing Mapping Profile JSON', async () => {
    const user = userEvent.setup();
    const tableWithCleanup: SelectedSourceTable = {
      ...TABLE_A,
      ignore_rules: {
        manual_rows: [3],
        manual_ranges: '10-12',
        column_rules: [{ column: 'Status', value: 'Discontinued', match_empty: false }],
      },
      merge_rules: {
        default_vertical: 'fill',
        default_horizontal: 'ignore_row',
        column_overrides: { Category: 'fill' },
        region_overrides: {},
      },
    };

    mockedApi.matchProfiles.mockResolvedValue([]);
    mockedApi.createProfile.mockImplementation(async (payload) => ({
      id: 'imported-profile-1',
      ...payload,
      created_at: '2026-12-03T00:00:00Z',
      updated_at: '2026-12-03T00:00:00Z',
    }));

    let exportedBlob: Blob | null = null;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
      exportedBlob = blob as Blob;
      return 'blob:mock-profile';
    });
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      function ExportImportHarness() {
        const [tableMappings, setTableMappings] = useState<Record<string, FieldMappingRule[]>>({});
        return (
          <MapFieldsStep
            schema={SCHEMA}
            selectedTables={[tableWithCleanup]}
            tableMappings={tableMappings}
            onTableMappingsChange={setTableMappings}
            onGoToStep={() => {}}
          />
        );
      }

      render(<ExportImportHarness />);

      await waitFor(() => {
        expect(mockedApi.matchProfiles).toHaveBeenCalled();
      });

      const nameInput = screen.getByLabelText(/mapping profile name/i);
      await user.type(nameInput, 'Vendor Export');
      await user.click(screen.getByRole('button', { name: /export json/i }));

      expect(exportedBlob).not.toBeNull();
      const exportedText = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(exportedBlob!);
      });
      const exportedJson = JSON.parse(exportedText);
      expect(exportedJson.column_ignore_rules).toEqual(tableWithCleanup.ignore_rules!.column_rules);
      expect(exportedJson.merge_rules).toEqual(tableWithCleanup.merge_rules);
      expect(exportedJson).not.toHaveProperty('manual_rows');
      expect(exportedJson).not.toHaveProperty('manual_ranges');

      // Re-import the exported JSON file via the Import JSON input
      const importInput = screen.getByLabelText(/import mapping profile json/i);
      const importFile = new File([exportedText], 'vendor-export.profile.json', {
        type: 'application/json',
      });
      // jsdom File may lack .text() in some versions; ensure it works reliably
      Object.defineProperty(importFile, 'text', {
        value: async () => exportedText,
      });

      await user.upload(importInput, importFile);

      await waitFor(() => {
        expect(mockedApi.createProfile).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Vendor Export',
            column_ignore_rules: tableWithCleanup.ignore_rules!.column_rules,
            merge_rules: tableWithCleanup.merge_rules,
          }),
        );
      });
    } finally {
      clickSpy.mockRestore();
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it('validates .json file before reading in ProfileMatchBar and enforces strict shape, size, enum, and segment checks in parseImportedProfileJson', async () => {
    const { MAX_JSON_FILE_BYTES } = await import('../utils/jsonCompare');
    const { parseImportedProfileJson } = await import('../utils/profileIo');

    // 1. parseImportedProfileJson rejects oversized text, RangeError, non-plain-object, invalid enums, and unsafe shapes
    expect(() => parseImportedProfileJson('x'.repeat(MAX_JSON_FILE_BYTES + 1), 'p.json', 's1')).toThrow(
      /20 MB/i,
    );

    const origParse = JSON.parse;
    const rangeSpy = vi.spyOn(JSON, 'parse').mockImplementationOnce(() => {
      throw new RangeError('Maximum call stack size exceeded');
    });
    expect(() => parseImportedProfileJson('{}', 'p.json', 's1')).toThrow(/nesting depth/i);
    rangeSpy.mockRestore();
    JSON.parse = origParse;

    expect(() => parseImportedProfileJson('[]', 'p.json', 's1')).toThrow(/JSON object/i);
    expect(() =>
      parseImportedProfileJson(
        JSON.stringify({
          name: 'BadVertical',
          source_headers: ['SKU'],
          mappings: [],
          merge_rules: { default_vertical: 'evil', default_horizontal: 'ignore_row' },
        }),
        'p.json',
        's1',
      ),
    ).toThrow(/default_vertical/i);

    expect(() =>
      parseImportedProfileJson(
        JSON.stringify({
          name: 'BadHorizontal',
          source_headers: ['SKU'],
          mappings: [],
          merge_rules: { default_vertical: 'fill', default_horizontal: 'bad' },
        }),
        'p.json',
        's1',
      ),
    ).toThrow(/default_horizontal/i);

    expect(() =>
      parseImportedProfileJson(
        JSON.stringify({
          name: 'UnsafePath',
          source_headers: ['SKU'],
          mappings: [{ target_path: 'order.__proto__.sku', source_columns: ['SKU'] }],
        }),
        'p.json',
        's1',
      ),
    ).toThrow(/target_path/i);

    expect(() =>
      parseImportedProfileJson(
        JSON.stringify({
          name: 'BadMappingShape',
          source_headers: ['SKU'],
          mappings: [{ target_path: 'order.sku', source_columns: 'SKU' }],
        }),
        'p.json',
        's1',
      ),
    ).toThrow(/source_columns/i);

    expect(() =>
      parseImportedProfileJson(
        JSON.stringify({
          name: 'UnsafeIgnoreRule',
          source_headers: ['SKU'],
          mappings: [],
          column_ignore_rules: [{ column: 'constructor', value: 'x', match_empty: false }],
        }),
        'p.json',
        's1',
      ),
    ).toThrow(/column_ignore_rules/i);

    // 2. ProfileMatchBar validates extension and size before calling file.text()
    mockedApi.matchProfiles.mockResolvedValue([]);
    const user = userEvent.setup({ applyAccept: false });
    render(<Harness />);
    await waitFor(() => {
      expect(mockedApi.matchProfiles).toHaveBeenCalled();
    });

    const importInput = screen.getByLabelText(/import mapping profile json/i);
    const badExtFile = new File(['{}'], 'bad.csv', { type: 'text/csv' });
    const textSpy = vi.fn(async () => '{}');
    Object.defineProperty(badExtFile, 'text', { value: textSpy });
    await user.upload(importInput, badExtFile);

    expect(await screen.findByRole('alert')).toHaveTextContent(/upload a \.json file/i);
    expect(textSpy).not.toHaveBeenCalled();
    expect(mockedApi.createProfile).not.toHaveBeenCalled();

    const oversizedFile = new File(['{}'], 'huge.profile.json', { type: 'application/json' });
    const hugeTextSpy = vi.fn(async () => '{}');
    Object.defineProperty(oversizedFile, 'size', { value: MAX_JSON_FILE_BYTES + 1 });
    Object.defineProperty(oversizedFile, 'text', { value: hugeTextSpy });
    await user.upload(importInput, oversizedFile);

    expect(await screen.findByRole('alert')).toHaveTextContent(/20 MB/i);
    expect(hugeTextSpy).not.toHaveBeenCalled();
    expect(mockedApi.createProfile).not.toHaveBeenCalled();
  });
});

