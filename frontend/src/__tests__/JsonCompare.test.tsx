import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
    previewTransform: vi.fn(),
    exportTransform: vi.fn(),
    listProfiles: vi.fn(),
    matchProfiles: vi.fn(),
  },
}));

const mockedApi = vi.mocked(apiClient);

const SAMPLE_SCHEMA: TargetSchema = {
  id: 'schema-1',
  name: 'Orders Schema',
  fields: [{ path: 'order.id', type: 'string', required: true, default: null }],
  created_at: '2026-12-02T00:00:00Z',
  updated_at: '2026-12-02T00:00:00Z',
};

const FILE_A: UploadedSourceFile = {
  upload_id: 'upload-a',
  filename: 'orders.xlsx',
  sheets: [{ name: 'Orders', row_count: 2 }],
};

const PREVIEW_ORDERS: SheetPreview = {
  upload_id: 'upload-a',
  sheet: 'Orders',
  header_row: 1,
  headers: ['OrderID'],
  raw_rows: [
    { row_number: 1, cells: ['OrderID'] },
    { row_number: 2, cells: ['ORD-1'] },
  ],
  total_rows: 1,
};

describe('JSON Compare & Top-Shell Tool Switcher (#19)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    mockedApi.listSchemas.mockResolvedValue([SAMPLE_SCHEMA]);
    mockedApi.uploadSourceFile.mockResolvedValue(FILE_A);
    mockedApi.previewSheet.mockResolvedValue(PREVIEW_ORDERS);
    mockedApi.matchProfiles.mockResolvedValue([]);
  });

  it('switches tools via the top-shell Tool Switcher, toggles workflow nav visibility, preserves in-memory session state, and never writes JSON Compare inputs to Web Storage', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByDisplayValue('Orders Schema');

    // Tool switcher defaults to Excel → JSON with 4-step nav & Next Step visible
    const switcher = screen.getByRole('group', { name: /tool switcher/i });
    const excelBtn = within(switcher).getByRole('button', { name: /excel → json/i });
    const compareBtn = within(switcher).getByRole('button', { name: /json compare/i });

    expect(excelBtn).toHaveAttribute('aria-pressed', 'true');
    expect(compareBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('navigation', { name: /workflow steps/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next step/i })).toBeInTheDocument();

    // Advance to Step 2 and upload an Excel Source File so Excel workspace holds session state
    await user.click(screen.getByRole('button', { name: /next step/i }));
    const xlsxInput = screen.getByLabelText(/upload \.xlsx source files/i);
    await user.upload(
      xlsxInput,
      new File(['xlsx'], 'orders.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
    await screen.findByText('orders.xlsx');

    // Switch to JSON Compare -> 4-step nav and Next Step hide, brand & theme toggle remain
    await user.click(compareBtn);
    expect(compareBtn).toHaveAttribute('aria-pressed', 'true');
    expect(excelBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('navigation', { name: /workflow steps/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /next step/i })).not.toBeInTheDocument();
    expect(screen.getByText('Wrangler')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /switch to dark theme/i })).toBeInTheDocument();

    // Enter JSON into Baseline JSON and Comparison JSON
    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);
    await user.click(baselineBox);
    await user.paste('{"secret":"baseline-in-memory"}');
    await user.click(comparisonBox);
    await user.paste('{"secret":"comparison-in-memory"}');

    // Ephemeral invariant: JSON Compare inputs must never touch localStorage or sessionStorage
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem('wrangler-theme')).toBe('light');
    expect(sessionStorage.length).toBe(0);

    // Switch back to Excel → JSON -> Step 2 and uploaded orders.xlsx remain preserved
    await user.click(excelBtn);
    expect(screen.getByRole('navigation', { name: /workflow steps/i })).toBeInTheDocument();
    expect(screen.getByText('orders.xlsx')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /include orders from orders\.xlsx/i })).toBeChecked();

    // Switch back to JSON Compare -> Baseline & Comparison JSON remain preserved
    await user.click(compareBtn);
    expect(screen.getByLabelText(/baseline json/i)).toHaveValue('{"secret":"baseline-in-memory"}');
    expect(screen.getByLabelText(/comparison json/i)).toHaveValue('{"secret":"comparison-in-memory"}');
  });

  it('shows inline syntax error banners on invalid JSON and supports Format, Minify, Sort Keys, and Swap A ↔ B', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByDisplayValue('Orders Schema');
    await user.click(screen.getByRole('button', { name: /json compare/i }));

    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);
    const baselinePane = screen.getByTestId('baseline-editor-pane');
    const comparisonPane = screen.getByTestId('comparison-editor-pane');

    // Invalid JSON shows inline syntax error banner inside the offending pane only
    await user.click(baselineBox);
    await user.paste('{"b": 1,');

    const alert = within(baselinePane).getByRole('alert');
    expect(alert).toHaveTextContent(/syntax error|invalid json/i);
    expect(within(comparisonPane).queryByRole('alert')).not.toBeInTheDocument();

    // Format/Minify/Sort Keys are disabled while invalid
    expect(within(baselinePane).getByRole('button', { name: /format/i })).toBeDisabled();
    expect(within(baselinePane).getByRole('button', { name: /minify/i })).toBeDisabled();
    expect(within(baselinePane).getByRole('button', { name: /sort keys/i })).toBeDisabled();

    // Fixing syntax clears the error banner
    await user.clear(baselineBox);
    await user.click(baselineBox);
    await user.paste('{"z":1,"a":{"d":4,"c":3}}');
    expect(within(baselinePane).queryByRole('alert')).not.toBeInTheDocument();

    // Format pretty-prints with 2-space indentation
    await user.click(within(baselinePane).getByRole('button', { name: /format/i }));
    expect(baselineBox).toHaveValue('{\n  "z": 1,\n  "a": {\n    "d": 4,\n    "c": 3\n  }\n}');

    // Sort Keys sorts object keys recursively alphabetically
    await user.click(within(baselinePane).getByRole('button', { name: /sort keys/i }));
    expect(baselineBox).toHaveValue('{\n  "a": {\n    "c": 3,\n    "d": 4\n  },\n  "z": 1\n}');

    // Minify compacts into single-line JSON
    await user.click(within(baselinePane).getByRole('button', { name: /minify/i }));
    expect(baselineBox).toHaveValue('{"a":{"c":3,"d":4},"z":1}');

    // Populate Comparison JSON and Swap A ↔ B
    await user.click(comparisonBox);
    await user.paste('{"onlyInB":true}');
    await user.click(screen.getByRole('button', { name: /swap a ↔ b/i }));

    expect(baselineBox).toHaveValue('{"onlyInB":true}');
    expect(comparisonBox).toHaveValue('{"a":{"c":3,"d":4},"z":1}');
  });

  it('loads .json files via upload and drag-and-drop (FileReader) and rejects files over 20 MB without overwriting valid data', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByDisplayValue('Orders Schema');
    await user.click(screen.getByRole('button', { name: /json compare/i }));

    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);
    const baselinePane = screen.getByTestId('baseline-editor-pane');
    const comparisonPane = screen.getByTestId('comparison-editor-pane');

    // Upload a .json file into Baseline JSON via file input
    const baselineFileInput = within(baselinePane).getByLabelText(/upload baseline \.json file/i);
    const baselineFile = new File(['[{"id":"A1"}]'], 'baseline-orders.json', {
      type: 'application/json',
    });
    await user.upload(baselineFileInput, baselineFile);

    await waitFor(() => {
      expect(baselineBox).toHaveValue('[{"id":"A1"}]');
    });
    expect(within(baselinePane).getByText('baseline-orders.json')).toBeInTheDocument();

    // Drag and drop a .json file onto Comparison JSON pane
    const comparisonFile = new File(['[{"id":"B1"}]'], 'comparison-orders.json', {
      type: 'application/json',
    });
    fireEvent.dragOver(comparisonPane);
    fireEvent.drop(comparisonPane, {
      dataTransfer: { files: [comparisonFile] },
    });

    await waitFor(() => {
      expect(comparisonBox).toHaveValue('[{"id":"B1"}]');
    });
    expect(within(comparisonPane).getByText('comparison-orders.json')).toBeInTheDocument();

    // Reject oversized file (> 20 MB) cleanly without overwriting existing valid text
    const oversizedFile = new File(['{}'], 'too-big.json', { type: 'application/json' });
    Object.defineProperty(oversizedFile, 'size', { value: 21 * 1024 * 1024 });
    await user.upload(baselineFileInput, oversizedFile);

    const alert = await within(baselinePane).findByRole('alert');
    expect(alert).toHaveTextContent(/20 MB/i);
    expect(baselineBox).toHaveValue('[{"id":"A1"}]');
  });

  it('displays "Data is identical" when key-order-insensitive, detects key-order diffs when toggled off, and enforces strict types & nested array order', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByDisplayValue('Orders Schema');
    await user.click(screen.getByRole('button', { name: /json compare/i }));

    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);
    const ignoreKeyOrderCheckbox = screen.getByRole('checkbox', { name: /ignore key order/i });

    expect(ignoreKeyOrderCheckbox).toBeChecked();

    // 1. Key-order-only difference is identical by default
    await user.click(baselineBox);
    await user.paste('{"b":2,"a":{"y":10,"x":20}}');
    await user.click(comparisonBox);
    await user.paste('{"a":{"x":20,"y":10},"b":2}');

    const summary = screen.getByRole('region', { name: /comparison summary/i });
    expect(within(summary).getByText('Data is identical')).toBeInTheDocument();
    expect(within(summary).getByText(/1\s+same/i)).toBeInTheDocument();

    // 2. Turning off Ignore key order surfaces key-order diffs
    await user.click(ignoreKeyOrderCheckbox);
    expect(ignoreKeyOrderCheckbox).not.toBeChecked();
    expect(within(summary).queryByText('Data is identical')).not.toBeInTheDocument();
    expect(within(summary).getByText(/1\s+changed/i)).toBeInTheDocument();

    // Turn Ignore key order back on -> returns to Data is identical
    await user.click(ignoreKeyOrderCheckbox);
    expect(within(summary).getByText('Data is identical')).toBeInTheDocument();

    // 3. Strict JSON types ("100" vs 100), null vs missing, and order-sensitive nested arrays
    await user.clear(baselineBox);
    await user.click(baselineBox);
    await user.paste('{"amount":"100","note":null,"tags":["a","b"]}');

    await user.clear(comparisonBox);
    await user.click(comparisonBox);
    await user.paste('{"amount":100,"tags":["b","a"]}');

    const strictSummary = screen.getByRole('region', { name: /comparison summary/i });
    expect(within(strictSummary).queryByText('Data is identical')).not.toBeInTheDocument();
    expect(within(strictSummary).getByText(/1\s+changed/i)).toBeInTheDocument();

    const results = screen.getByRole('region', { name: /diff results/i });
    expect(within(results).getByText('amount')).toBeInTheDocument();
    expect(within(results).getByText('"100"')).toBeInTheDocument();
    expect(within(results).getByText('100')).toBeInTheDocument();
    expect(within(results).getByText('note')).toBeInTheDocument();
    expect(within(results).getByText('tags[0]')).toBeInTheDocument();
    expect(within(results).getByText('tags[1]')).toBeInTheDocument();
  });

  it('computes Same/Changed/Added/Removed counters and filters records with All | Changes Only | Identical', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByDisplayValue('Orders Schema');
    await user.click(screen.getByRole('button', { name: /json compare/i }));

    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);

    await user.click(baselineBox);
    await user.paste(
      JSON.stringify([
        { id: 'REC-1', status: 'ok' },
        { id: 'REC-2', status: 'pending' },
      ]),
    );
    await user.click(comparisonBox);
    await user.paste(
      JSON.stringify([
        { id: 'REC-1', status: 'ok' },
        { id: 'REC-2', status: 'shipped' },
        { id: 'REC-3', status: 'new' },
      ]),
    );

    const summary = screen.getByRole('region', { name: /comparison summary/i });
    expect(within(summary).getByText(/1\s+same/i)).toBeInTheDocument();
    expect(within(summary).getByText(/1\s+changed/i)).toBeInTheDocument();
    expect(within(summary).getByText(/1\s+added/i)).toBeInTheDocument();
    expect(within(summary).getByText(/0\s+removed/i)).toBeInTheDocument();

    const filterGroup = within(summary).getByRole('group', { name: /filter diff records/i });
    const allBtn = within(filterGroup).getByRole('button', { name: /^all/i });
    const changesBtn = within(filterGroup).getByRole('button', { name: /changes only/i });
    const identicalBtn = within(filterGroup).getByRole('button', { name: /^identical/i });

    expect(allBtn).toHaveAttribute('aria-pressed', 'true');

    const results = screen.getByRole('region', { name: /diff results/i });
    expect(within(results).getByText('[0]')).toBeInTheDocument();
    expect(within(results).getByText('[1]')).toBeInTheDocument();
    expect(within(results).getByText('[2]')).toBeInTheDocument();

    // Filter: Changes Only -> hides identical record [0]
    await user.click(changesBtn);
    expect(changesBtn).toHaveAttribute('aria-pressed', 'true');
    expect(within(results).queryByText('[0]')).not.toBeInTheDocument();
    expect(within(results).getByText('[1]')).toBeInTheDocument();
    expect(within(results).getByText('[2]')).toBeInTheDocument();

    // Filter: Identical -> shows only identical record [0]
    await user.click(identicalBtn);
    expect(identicalBtn).toHaveAttribute('aria-pressed', 'true');
    expect(within(results).getByText('[0]')).toBeInTheDocument();
    expect(within(results).queryByText('[1]')).not.toBeInTheDocument();
    expect(within(results).queryByText('[2]')).not.toBeInTheDocument();

    // Filter: All -> shows all 3 records again
    await user.click(allBtn);
    expect(within(results).getByText('[0]')).toBeInTheDocument();
    expect(within(results).getByText('[1]')).toBeInTheDocument();
    expect(within(results).getByText('[2]')).toBeInTheDocument();
  });

  it('safely isolates prototype-pollution keys (__proto__, constructor, prototype), renders XSS payloads as text, and enforces the 64-level recursion depth guard', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByDisplayValue('Orders Schema');
    await user.click(screen.getByRole('button', { name: /json compare/i }));

    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);
    const baselinePane = screen.getByTestId('baseline-editor-pane');

    // 1. Prototype pollution + Object.prototype method-shadowing keys + XSS-like string
    const protoPayload =
      '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"hacked":true}},"prototype":{"p":1},"hasOwnProperty":"shadow","xss":"<img src=x onerror=alert(1)>"}';
    await user.click(baselineBox);
    await user.paste(protoPayload);
    await user.click(comparisonBox);
    await user.paste('{"xss":"<img src=x onerror=alert(1)>"}');

    // Object.prototype must remain completely unpolluted
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).hacked).toBeUndefined();

    // Differences for __proto__, constructor, prototype, hasOwnProperty are surfaced as removed (not masked by Object.prototype)
    const results = screen.getByRole('region', { name: /diff results/i });
    expect(within(results).getByText('__proto__')).toBeInTheDocument();
    expect(within(results).getByText('constructor')).toBeInTheDocument();
    expect(within(results).getByText('prototype')).toBeInTheDocument();
    expect(within(results).getByText('hasOwnProperty')).toBeInTheDocument();

    // Sort Keys on Baseline with __proto__ must also keep Object.prototype clean and retain __proto__ safely
    await user.click(within(baselinePane).getByRole('button', { name: /sort keys/i }));
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(baselineBox).toHaveValue(
      '{\n  "__proto__": {\n    "polluted": "yes"\n  },\n  "constructor": {\n    "prototype": {\n      "hacked": true\n    }\n  },\n  "hasOwnProperty": "shadow",\n  "prototype": {\n    "p": 1\n  },\n  "xss": "<img src=x onerror=alert(1)>"\n}',
    );

    // 2. Deeply nested payloads (> 64 levels) stop safely with a clear depth alert and never crash
    const buildNested = (depth: number, leaf: unknown): unknown => {
      let current: unknown = leaf;
      for (let i = 0; i < depth; i += 1) {
        current = { n: current };
      }
      return current;
    };
    const deepA = JSON.stringify(buildNested(70, 'a'));
    const deepB = JSON.stringify(buildNested(70, 'b'));

    await user.clear(baselineBox);
    await user.click(baselineBox);
    await user.paste(deepA);

    await user.clear(comparisonBox);
    await user.click(comparisonBox);
    await user.paste(deepB);

    const summary = screen.getByRole('region', { name: /comparison summary/i });
    const depthAlert = within(summary).getByRole('alert');
    expect(depthAlert).toHaveTextContent(/64 levels/i);
    expect(within(summary).queryByText('Data is identical')).not.toBeInTheDocument();

    // Clicking Sort Keys on > 64-level JSON displays an inline depth error without crashing or losing input
    await user.click(within(baselinePane).getByRole('button', { name: /sort keys/i }));
    const editorDepthAlert = within(baselinePane).getByRole('alert');
    expect(editorDepthAlert).toHaveTextContent(/64 levels/i);
    expect(baselineBox).toHaveValue(deepA);
  });
});
