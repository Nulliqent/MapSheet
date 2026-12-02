import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { apiClient } from '../api/client';
import type { TargetSchema } from '../types/domain';

vi.mock('../api/client', () => ({
  apiClient: {
    listSchemas: vi.fn(),
    createSchema: vi.fn(),
    updateSchema: vi.fn(),
    deleteSchema: vi.fn(),
    inferSchema: vi.fn(),
  },
}));

const mockedApi = vi.mocked(apiClient);

describe('MapSheet 4-Step Shell & Target Schema Builder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.removeAttribute('data-theme');
    localStorage.clear();
  });

  it('shows empty state on first load and toggles Cartographic light / Dark-Room dark theme', async () => {
    mockedApi.listSchemas.mockResolvedValueOnce([]);
    const user = userEvent.setup();

    render(<App />);

    expect(await screen.findByText(/Create your first Target Schema/i)).toBeInTheDocument();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    const themeBtn = screen.getByRole('button', { name: /switch to dark theme/i });
    await user.click(themeBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    await user.click(screen.getByRole('button', { name: /switch to light theme/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('creates a named Target Schema with nested dot-path fields', async () => {
    mockedApi.listSchemas.mockResolvedValueOnce([]);
    const saved: TargetSchema = {
      id: 'schema-1',
      name: 'Product Catalog',
      fields: [{ path: 'product.sku', type: 'string', required: true, default: null }],
      created_at: '2026-12-02T00:00:00Z',
      updated_at: '2026-12-02T00:00:00Z',
    };
    mockedApi.createSchema.mockResolvedValueOnce(saved);

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText(/Create your first Target Schema/i);
    await user.click(screen.getByRole('button', { name: /new target schema/i }));

    const nameInput = screen.getByLabelText(/schema name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Product Catalog');

    const pathInput = screen.getByPlaceholderText(/e\.g\. product\.sku/i);
    await user.type(pathInput, 'product.sku');

    const reqCheckbox = screen.getByRole('checkbox', { name: /required/i });
    await user.click(reqCheckbox);

    await user.click(screen.getByRole('button', { name: /save target schema/i }));

    await waitFor(() => {
      expect(mockedApi.createSchema).toHaveBeenCalledWith({
        name: 'Product Catalog',
        fields: [{ path: 'product.sku', type: 'string', required: true, default: null }],
      });
    });

    expect(await screen.findByText('Product Catalog')).toBeInTheDocument();
  });

  it('infers Target Schema fields from pasted sample JSON', async () => {
    mockedApi.listSchemas.mockResolvedValueOnce([]);
    mockedApi.inferSchema.mockResolvedValueOnce({
      fields: [
        { path: 'product.sku', type: 'string', required: true, default: null },
        { path: 'product.price', type: 'number', required: true, default: null },
      ],
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText(/Create your first Target Schema/i);
    await user.click(screen.getByRole('button', { name: /paste sample json/i }));

    const jsonBox = screen.getByLabelText(/sample json/i);
    await user.click(jsonBox);
    await user.paste('{"product":{"sku":"PRD-1","price":42.5}}');

    await user.click(screen.getByRole('button', { name: /infer fields/i }));

    await waitFor(() => {
      expect(mockedApi.inferSchema).toHaveBeenCalledWith({
        product: { sku: 'PRD-1', price: 42.5 },
      });
    });

    expect(await screen.findByDisplayValue('product.sku')).toBeInTheDocument();
    expect(screen.getByDisplayValue('product.price')).toBeInTheDocument();
  });
});
