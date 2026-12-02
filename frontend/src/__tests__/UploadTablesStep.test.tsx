import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { apiClient } from '../api/client';
import type { SheetPreview, TargetSchema, UploadedSourceFile } from '../types/domain';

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
  },
}));

const mockedApi = vi.mocked(apiClient);

const SAMPLE_SCHEMA: TargetSchema = {
  id: 'schema-1',
  name: 'Product Catalog',
  fields: [{ path: 'product.sku', type: 'string', required: true, default: null }],
  created_at: '2026-12-02T00:00:00Z',
  updated_at: '2026-12-02T00:00:00Z',
};

const FILE_A: UploadedSourceFile = {
  upload_id: 'upload-a',
  filename: 'vendor_a.xlsx',
  sheets: [
    { name: 'Catalog', row_count: 5 },
    { name: 'Archive', row_count: 2 },
  ],
};

const FILE_B: UploadedSourceFile = {
  upload_id: 'upload-b',
  filename: 'vendor_b.xlsx',
  sheets: [{ name: 'Q4 Pricing', row_count: 4 }],
};

const PREVIEW_CATALOG_R1: SheetPreview = {
  upload_id: 'upload-a',
  sheet: 'Catalog',
  header_row: 1,
  headers: ['Acme Export Q4'],
  raw_rows: [
    { row_number: 1, cells: ['Acme Export Q4', null, null] },
    { row_number: 2, cells: [null, null, null] },
    { row_number: 3, cells: ['SKU', 'Product Name', 'Price'] },
    { row_number: 4, cells: ['PRD-1', 'Widget', 19.5] },
    { row_number: 5, cells: ['PRD-2', 'Gadget', 42.0] },
  ],
  total_rows: 3,
};

const PREVIEW_CATALOG_R3: SheetPreview = {
  upload_id: 'upload-a',
  sheet: 'Catalog',
  header_row: 3,
  headers: ['SKU', 'Product Name', 'Price'],
  raw_rows: PREVIEW_CATALOG_R1.raw_rows,
  total_rows: 2,
};

const PREVIEW_Q4: SheetPreview = {
  upload_id: 'upload-b',
  sheet: 'Q4 Pricing',
  header_row: 1,
  headers: ['Item Code', 'Unit Price'],
  raw_rows: [
    { row_number: 1, cells: ['Item Code', 'Unit Price'] },
    { row_number: 2, cells: ['PRD-9', 99.0] },
  ],
  total_rows: 1,
};

describe('Step 2: Upload & Tables', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockedApi.listSchemas.mockResolvedValue([SAMPLE_SCHEMA]);
  });

  async function goToStep2(user: ReturnType<typeof userEvent.setup>) {
    render(<App />);
    await screen.findByDisplayValue('Product Catalog');
    await user.click(screen.getByRole('button', { name: /2\. upload & tables/i }));
  }

  it('uploads multiple .xlsx Source Files, toggles worksheets across files, and preserves state across steps', async () => {
    mockedApi.uploadSourceFile
      .mockResolvedValueOnce(FILE_A)
      .mockResolvedValueOnce(FILE_B);
    mockedApi.previewSheet
      .mockResolvedValueOnce(PREVIEW_CATALOG_R1)
      .mockResolvedValueOnce(PREVIEW_Q4);

    const user = userEvent.setup();
    await goToStep2(user);

    const fileInput = screen.getByLabelText(/upload \.xlsx source files/i);
    const f1 = new File(['xlsx-a'], 'vendor_a.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const f2 = new File(['xlsx-b'], 'vendor_b.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    await user.upload(fileInput, [f1, f2]);

    await waitFor(() => {
      expect(mockedApi.uploadSourceFile).toHaveBeenCalledTimes(2);
    });

    expect(await screen.findByText('vendor_a.xlsx')).toBeInTheDocument();
    expect(screen.getByText('vendor_b.xlsx')).toBeInTheDocument();

    // First sheet of first file is auto-selected and previewed
    const catalogCheckbox = screen.getByRole('checkbox', { name: /include catalog from vendor_a\.xlsx/i });
    expect(catalogCheckbox).toBeChecked();

    // Toggle a worksheet from the second file
    const q4Checkbox = screen.getByRole('checkbox', { name: /include q4 pricing from vendor_b\.xlsx/i });
    await user.click(q4Checkbox);
    expect(q4Checkbox).toBeChecked();

    // Navigate away to Step 1 and back to Step 2 — uploaded files & selections persist
    await user.click(screen.getByRole('button', { name: /1\. target schema/i }));
    expect(screen.getByDisplayValue('Product Catalog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /2\. upload & tables/i }));

    expect(screen.getByText('vendor_a.xlsx')).toBeInTheDocument();
    expect(screen.getByText('vendor_b.xlsx')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /include q4 pricing from vendor_b\.xlsx/i })).toBeChecked();
  });

  it('rejects non-.xlsx files with a clear validation error without uploading them', async () => {
    const user = userEvent.setup({ applyAccept: false });
    await goToStep2(user);

    const fileInput = screen.getByLabelText(/upload \.xlsx source files/i);
    const badFile = new File(['a,b\n1,2'], 'legacy.csv', { type: 'text/csv' });

    await user.upload(fileInput, badFile);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/\.xlsx/i);
    expect(mockedApi.uploadSourceFile).not.toHaveBeenCalled();
  });

  it('updates header row and extracted column headers when clicking a preview row', async () => {
    mockedApi.uploadSourceFile.mockResolvedValueOnce(FILE_A);
    mockedApi.previewSheet
      .mockResolvedValueOnce(PREVIEW_CATALOG_R1)
      .mockResolvedValueOnce(PREVIEW_CATALOG_R3);

    const user = userEvent.setup();
    await goToStep2(user);

    const fileInput = screen.getByLabelText(/upload \.xlsx source files/i);
    const f1 = new File(['xlsx-a'], 'vendor_a.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await user.upload(fileInput, f1);

    // Wait for initial row 1 preview
    const headersStripInitial = await screen.findByTestId('extracted-headers');
    await waitFor(() => {
      expect(within(headersStripInitial).getByText('Acme Export Q4')).toBeInTheDocument();
    });

    // Click row 3 in the raw preview table to select it as the header row
    const row3Button = screen.getByRole('button', { name: /select row 3 as header/i });
    await user.click(row3Button);

    await waitFor(() => {
      expect(mockedApi.previewSheet).toHaveBeenCalledWith('upload-a', 'Catalog', 3);
    });

    // Extracted headers strip updates to SKU, Product Name, Price
    const headersStrip = await screen.findByTestId('extracted-headers');
    await waitFor(() => {
      expect(within(headersStrip).getByText('SKU')).toBeInTheDocument();
      expect(within(headersStrip).getByText('Product Name')).toBeInTheDocument();
      expect(within(headersStrip).getByText('Price')).toBeInTheDocument();
    });

    // Header row input reflects 3
    expect(screen.getByLabelText(/header row/i)).toHaveValue(3);
  });

  it('removes an uploaded Source File via DELETE API and clears its Source Tables', async () => {
    mockedApi.uploadSourceFile.mockResolvedValueOnce(FILE_A);
    mockedApi.previewSheet.mockResolvedValueOnce(PREVIEW_CATALOG_R1);
    mockedApi.deleteSourceFile.mockResolvedValueOnce(undefined);

    const user = userEvent.setup();
    await goToStep2(user);

    const fileInput = screen.getByLabelText(/upload \.xlsx source files/i);
    const f1 = new File(['xlsx-a'], 'vendor_a.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await user.upload(fileInput, f1);

    expect(await screen.findByText('vendor_a.xlsx')).toBeInTheDocument();

    const removeBtn = screen.getByRole('button', { name: /remove vendor_a\.xlsx/i });
    await user.click(removeBtn);

    await waitFor(() => {
      expect(mockedApi.deleteSourceFile).toHaveBeenCalledWith('upload-a');
    });

    expect(screen.queryByText('vendor_a.xlsx')).not.toBeInTheDocument();
    expect(screen.getByText(/Drop \.xlsx Source Files here/i)).toBeInTheDocument();
  });
});
