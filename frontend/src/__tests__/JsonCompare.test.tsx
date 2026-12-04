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

describe('JSON Compare: Compare Key sorting, matching & wrapper array paths (#20)', () => {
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

  it('auto-discovers Compare Keys safely, aligns shuffled identical lists into "Data is identical", sorts naturally/numerically ASC & DESC with null/missing at bottom, and toggles Match records by key', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByDisplayValue('Orders Schema');
    await user.click(screen.getByRole('button', { name: /json compare/i }));

    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);

    const baselinePayload = JSON.stringify([
      { order: { id: 'ORD-10' }, amount: 100, active: true },
      { order: { id: 'ORD-2' }, amount: 20, active: false },
      { order: { id: 'ORD-1' }, amount: 5, active: true },
      { order: { id: null }, amount: null, active: false },
    ]);
    const comparisonPayload = JSON.stringify([
      { active: false, amount: 20, order: { id: 'ORD-2' } },
      { active: false, amount: null, order: { id: null } },
      { active: true, amount: 5, order: { id: 'ORD-1' } },
      { active: true, amount: 100, order: { id: 'ORD-10' } },
    ]);

    await user.click(baselineBox);
    await user.paste(baselinePayload);
    await user.click(comparisonBox);
    await user.paste(comparisonPayload);

    // Unsorted shuffled lists show positional differences initially
    const summary = screen.getByRole('region', { name: /comparison summary/i });
    expect(within(summary).queryByText('Data is identical')).not.toBeInTheDocument();

    // Compare Key dropdown auto-discovers leaf dot-paths (including nested order.id, amount, active)
    const compareKeySelect = screen.getByLabelText(/compare key/i);
    const optionValues = within(compareKeySelect)
      .getAllByRole('option')
      .map((opt) => (opt as HTMLOptionElement).value);
    expect(optionValues).toContain('order.id');
    expect(optionValues).toContain('amount');
    expect(optionValues).toContain('active');

    // Match records by key is enabled by default
    const matchByKeyCheckbox = screen.getByRole('checkbox', { name: /match records by key/i });
    expect(matchByKeyCheckbox).toBeChecked();

    // Selecting Compare Key "order.id" sorts both arrays naturally (ORD-1 < ORD-2 < ORD-10, null at bottom) and aligns -> Data is identical
    await user.selectOptions(compareKeySelect, 'order.id');
    expect(within(summary).getByText('Data is identical')).toBeInTheDocument();

    const results = screen.getByRole('region', { name: /diff results/i });
    const getDisplayedKeys = () =>
      Array.from(results.querySelectorAll('[data-testid="diff-record-key"]')).map(
        (el) => el.textContent,
      );

    expect(getDisplayedKeys()).toEqual(['ORD-1', 'ORD-2', 'ORD-10', '(missing key) #1']);

    // Switching sort direction to DESC reverses ORD-10 -> ORD-2 -> ORD-1 while keeping null/missing at the bottom
    await user.click(screen.getByRole('button', { name: /^desc$/i }));
    expect(getDisplayedKeys()).toEqual(['ORD-10', 'ORD-2', 'ORD-1', '(missing key) #1']);

    // Sorting numerically by "amount" DESC orders 100 -> 20 -> 5 with null still at the bottom
    await user.selectOptions(compareKeySelect, 'amount');
    expect(getDisplayedKeys()).toEqual(['100', '20', '5', '(missing key) #1']);

    // Switching back to ASC orders 5 -> 20 -> 100 with null still at the bottom
    await user.click(screen.getByRole('button', { name: /^asc$/i }));
    expect(getDisplayedKeys()).toEqual(['5', '20', '100', '(missing key) #1']);

    // Sorting by boolean "active" ASC orders false < true; DESC orders true > false
    await user.selectOptions(compareKeySelect, 'active');
    expect(getDisplayedKeys()).toEqual(['false #1', 'false #2', 'true #1', 'true #2']);
    await user.click(screen.getByRole('button', { name: /^desc$/i }));
    expect(getDisplayedKeys()).toEqual(['true #1', 'true #2', 'false #1', 'false #2']);

    // Toggling "Match records by key" OFF falls back to positional index matching ([0], [1], ...)
    await user.selectOptions(compareKeySelect, 'order.id');
    await user.click(matchByKeyCheckbox);
    expect(matchByKeyCheckbox).not.toBeChecked();
    expect(getDisplayedKeys()).toEqual(['[0]', '[1]', '[2]', '[3]']);

    // With an inserted record in Comparison, Match by key aligns without cascading false diffs, while Match by index cascades
    await user.clear(baselineBox);
    await user.click(baselineBox);
    await user.paste(JSON.stringify([{ id: 'A', v: 1 }, { id: 'C', v: 3 }]));
    await user.clear(comparisonBox);
    await user.click(comparisonBox);
    await user.paste(JSON.stringify([{ id: 'A', v: 1 }, { id: 'B', v: 2 }, { id: 'C', v: 3 }]));

    await user.click(screen.getByRole('button', { name: /^asc$/i }));
    await user.selectOptions(compareKeySelect, 'id');
    const updatedSummary = screen.getByRole('region', { name: /comparison summary/i });
    // Match by key is currently OFF -> positional [0] identical, [1] changed (C->B), [2] added (C)
    expect(within(updatedSummary).getByText(/1\s+same/i)).toBeInTheDocument();
    expect(within(updatedSummary).getByText(/1\s+changed/i)).toBeInTheDocument();
    expect(within(updatedSummary).getByText(/1\s+added/i)).toBeInTheDocument();

    // Turn Match records by key back ON -> A same, B added, C same (0 changed!)
    await user.click(matchByKeyCheckbox);
    expect(within(updatedSummary).getByText(/2\s+same/i)).toBeInTheDocument();
    expect(within(updatedSummary).getByText(/0\s+changed/i)).toBeInTheDocument();
    expect(within(updatedSummary).getByText(/1\s+added/i)).toBeInTheDocument();
  });

  it('never drops duplicate or missing Compare Keys, shows warning badges/counts, pairs duplicates by occurrence order, and groups missing keys at the bottom', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByDisplayValue('Orders Schema');
    await user.click(screen.getByRole('button', { name: /json compare/i }));

    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);

    await user.click(baselineBox);
    await user.paste(
      JSON.stringify([
        { id: 'ORD-1041', qty: 1 },
        { note: 'no-id' },
        { id: 'ORD-1041', qty: 2 },
        { id: null, note: 'null-id' },
        { id: 'ORD-1040', qty: 10 },
      ]),
    );
    await user.click(comparisonBox);
    await user.paste(
      JSON.stringify([
        { id: 'ORD-1040', qty: 10 },
        { id: 'ORD-1041', qty: 1 },
        { id: 'ORD-1041', qty: 99 },
        { id: 'ORD-1041', qty: 3 },
        { note: 'no-id' },
      ]),
    );

    const compareKeySelect = screen.getByLabelText(/compare key/i);
    await user.selectOptions(compareKeySelect, 'id');

    const summary = screen.getByRole('region', { name: /comparison summary/i });
    expect(within(summary).getByText(/1\s+duplicate key/i)).toBeInTheDocument();
    expect(within(summary).getByText(/2\s+missing keys/i)).toBeInTheDocument();
    expect(within(summary).getByText(/3\s+same/i)).toBeInTheDocument();
    expect(within(summary).getByText(/1\s+changed/i)).toBeInTheDocument();
    expect(within(summary).getByText(/1\s+added/i)).toBeInTheDocument();
    expect(within(summary).getByText(/1\s+removed/i)).toBeInTheDocument();

    const results = screen.getByRole('region', { name: /diff results/i });
    const displayedKeys = Array.from(
      results.querySelectorAll('[data-testid="diff-record-key"]'),
    ).map((el) => el.textContent);

    expect(displayedKeys).toEqual([
      'ORD-1040',
      'ORD-1041 #1',
      'ORD-1041 #2',
      'ORD-1041 #3',
      '(missing key) #1',
      '(missing key) #2',
    ]);

    expect(within(results).getAllByText('DUPLICATE KEY')).toHaveLength(3);
    expect(within(results).getAllByText('MISSING KEY')).toHaveLength(2);
  });

  it('rewrites both Baseline JSON and Comparison JSON editors via Apply Sort to Editors in sorted and optionally key-ordered form', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByDisplayValue('Orders Schema');
    await user.click(screen.getByRole('button', { name: /json compare/i }));

    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);
    const applySortBtn = screen.getByRole('button', { name: /apply sort to editors/i });

    expect(applySortBtn).toBeDisabled();

    await user.click(baselineBox);
    await user.paste('[{"z":1,"id":"ORD-10"},{"z":2,"id":"ORD-2"}]');
    await user.click(comparisonBox);
    await user.paste('[{"id":"ORD-2","z":2},{"id":"ORD-10","z":1}]');

    expect(applySortBtn).toBeEnabled();

    await user.selectOptions(screen.getByLabelText(/compare key/i), 'id');
    await user.click(applySortBtn);

    // Ignore key order is ON by default -> both arrays sorted by id ASC AND object keys sorted alphabetically
    expect(baselineBox).toHaveValue(
      JSON.stringify(
        [
          { id: 'ORD-2', z: 2 },
          { id: 'ORD-10', z: 1 },
        ],
        null,
        2,
      ),
    );
    expect(comparisonBox).toHaveValue(
      JSON.stringify(
        [
          { id: 'ORD-2', z: 2 },
          { id: 'ORD-10', z: 1 },
        ],
        null,
        2,
      ),
    );

    // With Ignore key order OFF, Apply Sort to Editors sorts array items DESC while preserving original object key order
    await user.click(screen.getByRole('checkbox', { name: /ignore key order/i }));
    await user.clear(baselineBox);
    await user.click(baselineBox);
    await user.paste('[{"z":2,"id":"ORD-2"},{"z":1,"id":"ORD-10"}]');

    await user.selectOptions(screen.getByLabelText(/compare key/i), 'id');
    await user.click(screen.getByRole('button', { name: /^desc$/i }));
    await user.click(applySortBtn);

    expect(baselineBox).toHaveValue(
      JSON.stringify(
        [
          { z: 1, id: 'ORD-10' },
          { z: 2, id: 'ORD-2' },
        ],
        null,
        2,
      ),
    );
    expect(comparisonBox).toHaveValue(
      JSON.stringify(
        [
          { id: 'ORD-10', z: 1 },
          { id: 'ORD-2', z: 2 },
        ],
        null,
        2,
      ),
    );
  });

  it('surfaces nested array path selector for wrapper objects, guards Compare Key & Array Path discovery against __proto__/constructor/prototype, and preserves wrapper fields on Apply Sort to Editors', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByDisplayValue('Orders Schema');
    await user.click(screen.getByRole('button', { name: /json compare/i }));

    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);

    const wrapperBaseline =
      '{"meta":{"env":"prod"},"__proto__":{"evil":[1]},"constructor":{"bad":[2]},"prototype":{"trap":[3]},"customers":[{"cid":"C-2"}],"data":{"orders":[{"z":1,"order":{"id":"ORD-10"},"__proto__":{"polluted":true},"constructor":{"hack":1},"prototype":{"p":1}},{"z":2,"order":{"id":"ORD-2"}}]}}';
    const wrapperComparison =
      '{"meta":{"env":"staging"},"__proto__":{"evil":[1]},"constructor":{"bad":[2]},"prototype":{"trap":[3]},"customers":[{"cid":"C-2"}],"data":{"orders":[{"order":{"id":"ORD-2"},"z":2},{"order":{"id":"ORD-10"},"z":1,"__proto__":{"polluted":true},"constructor":{"hack":1},"prototype":{"p":1}}]}}';

    await user.click(baselineBox);
    await user.paste(wrapperBaseline);
    await user.click(comparisonBox);
    await user.paste(wrapperComparison);

    // Array Path selector surfaces nested array paths without __proto__/constructor/prototype
    const arrayPathSelect = screen.getByLabelText(/array path/i);
    const arrayPathOptions = within(arrayPathSelect)
      .getAllByRole('option')
      .map((opt) => (opt as HTMLOptionElement).value);
    expect(arrayPathOptions).toEqual(['', 'customers', 'data.orders']);

    // Default is Root object (direct) -> meta.env diff surfaces
    const summary = screen.getByRole('region', { name: /comparison summary/i });
    expect(within(summary).queryByText('Data is identical')).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: /diff results/i })).getByText('meta.env')).toBeInTheDocument();

    // Selecting nested array path "data.orders" discovers Compare Keys safely and hides __proto__/constructor/prototype
    await user.selectOptions(arrayPathSelect, 'data.orders');
    const compareKeySelect = screen.getByLabelText(/compare key/i);
    const compareKeyOptions = within(compareKeySelect)
      .getAllByRole('option')
      .map((opt) => (opt as HTMLOptionElement).value);
    expect(compareKeyOptions).toContain('order.id');
    expect(compareKeyOptions).toContain('z');
    expect(compareKeyOptions.some((k) => k.includes('__proto__') || k.includes('constructor') || k.includes('prototype'))).toBe(false);

    // Selecting "order.id" sorts & matches data.orders -> Data is identical
    await user.selectOptions(compareKeySelect, 'order.id');
    expect(within(summary).getByText('Data is identical')).toBeInTheDocument();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    // Apply Sort to Editors preserves wrapper metadata and customers while sorting data.orders
    await user.click(screen.getByRole('button', { name: /apply sort to editors/i }));
    const parsedAfterApply = JSON.parse((baselineBox as HTMLTextAreaElement).value) as {
      meta: { env: string };
      customers: { cid: string }[];
      data: { orders: { order: { id: string } }[] };
    };
    expect(parsedAfterApply.meta).toEqual({ env: 'prod' });
    expect(parsedAfterApply.customers).toEqual([{ cid: 'C-2' }]);
    expect(parsedAfterApply.data.orders.map((o) => o.order.id)).toEqual(['ORD-2', 'ORD-10']);

    // Switching back to Root object (direct) resumes comparing the root wrapper object
    await user.selectOptions(arrayPathSelect, '');
    expect(within(summary).queryByText('Data is identical')).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: /diff results/i })).getByText('meta.env')).toBeInTheDocument();
  });

  it('handles mixed-type natural sorting (ASC/DESC with null always bottom), treats 0/false/"" as valid keys, and prevents "100" vs 100 key collisions', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByDisplayValue('Orders Schema');
    await user.click(screen.getByRole('button', { name: /json compare/i }));

    const baselineBox = screen.getByLabelText(/baseline json/i);
    const comparisonBox = screen.getByLabelText(/comparison json/i);

    const mixedBaseline = JSON.stringify([
      { k: 'ORD-10' },
      { k: null },
      { k: 100 },
      { k: false },
      { k: 'ORD-2' },
      { k: 0 },
      { k: '' },
      { k: '100' },
      { k: true },
      { k: 2 },
    ]);
    const mixedComparison = JSON.stringify([
      { k: 2 },
      { k: true },
      { k: '100' },
      { k: '' },
      { k: 0 },
      { k: 'ORD-2' },
      { k: false },
      { k: 100 },
      { k: null },
      { k: 'ORD-10' },
    ]);

    await user.click(baselineBox);
    await user.paste(mixedBaseline);
    await user.click(comparisonBox);
    await user.paste(mixedComparison);

    await user.selectOptions(screen.getByLabelText(/compare key/i), 'k');

    const summary = screen.getByRole('region', { name: /comparison summary/i });
    expect(within(summary).getByText('Data is identical')).toBeInTheDocument();
    // Only null is a missing key; 0, false, and "" are valid non-missing keys
    expect(within(summary).getByText(/1\s+missing key/i)).toBeInTheDocument();
    expect(within(summary).queryByText(/duplicate key/i)).not.toBeInTheDocument();

    const results = screen.getByRole('region', { name: /diff results/i });
    const getDisplayedKeys = () =>
      Array.from(results.querySelectorAll('[data-testid="diff-record-key"]')).map(
        (el) => el.textContent,
      );

    // ASC: booleans (false < true) -> numbers (0 < 2 < 100) -> strings ("" < "100" < "ORD-2" < "ORD-10") -> null bottom
    expect(getDisplayedKeys()).toEqual([
      'false',
      'true',
      '0',
      '2',
      '100',
      '""',
      '"100"',
      'ORD-2',
      'ORD-10',
      '(missing key) #1',
    ]);

    // DESC: strings ("ORD-10" > "ORD-2" > "100" > "") -> numbers (100 > 2 > 0) -> booleans (true > false) -> null STILL bottom
    await user.click(screen.getByRole('button', { name: /^desc$/i }));
    expect(getDisplayedKeys()).toEqual([
      'ORD-10',
      'ORD-2',
      '"100"',
      '""',
      '100',
      '2',
      '0',
      'true',
      'false',
      '(missing key) #1',
    ]);
  });
});





