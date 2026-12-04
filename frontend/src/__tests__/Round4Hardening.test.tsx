import { describe, expect, it, vi } from 'vitest';
import type { ColumnGarbageRule, FieldMappingRule, TargetField } from '../types/domain';
import {
  appendSlotColumn,
  createDefaultRule,
  removeSlotColumn,
  updateSlotColumn,
} from '../utils/mappingHelpers';
import { tokenizeJson } from '../utils/jsonPreview';
import { buildTreeNodes, flattenTreeToLines } from '../utils/jsonTree';
import {
  MAX_FIELD_PATH_DEPTH,
  MAX_INFERRED_FIELDS,
  isInvalidFieldPath,
  parseDefaultValue,
  parseImportedSchemaField,
  parseImportedSchemaJson,
} from '../utils/schemaIo';
import {
  computeClampedPopoverPosition,
  createDefaultIgnoreRules,
  toggleColumnRuleInRules,
  toggleManualRowInRules,
} from '../utils/tableCleanup';
import { resolveNextPage } from '../hooks/usePreviewExportState';

const field = (path: string): TargetField => ({ path, type: 'string', required: false, default: null });

describe('schemaIo bounds', () => {
  it('rejects paths over depth and length bounds', () => {
    expect(isInvalidFieldPath(Array(MAX_FIELD_PATH_DEPTH).fill('a').join('.'))).toBe(false);
    expect(isInvalidFieldPath(Array(MAX_FIELD_PATH_DEPTH + 1).fill('a').join('.'))).toBe(true);
    expect(isInvalidFieldPath('a'.repeat(513))).toBe(true);
    expect(isInvalidFieldPath('a.__proto__.b')).toBe(true);
    expect(isInvalidFieldPath('  ')).toBe(true);
  });

  it('rejects imported schemas with too many fields or deep paths', () => {
    const tooMany = { fields: Array.from({ length: MAX_INFERRED_FIELDS + 1 }, (_, i) => field(`f${i}`)) };
    expect(() => parseImportedSchemaJson(JSON.stringify(tooMany), 'x.json')).toThrow(/exceeds/);
    const deep = Array(MAX_FIELD_PATH_DEPTH + 1).fill('a').join('.');
    expect(() => parseImportedSchemaField({ path: deep })).toThrow(/invalid or unsafe/);
  });

  it('parses names and default values', () => {
    expect(parseImportedSchemaJson('{"fields":[{"path":"a"}]}', 'my.json').name).toBe('my');
    expect(parseDefaultValue('3', 'number')).toBe(3);
    expect(parseDefaultValue('TRUE', 'boolean')).toBe(true);
    expect(parseDefaultValue('', 'string')).toBeNull();
  });
});

describe('jsonTree', () => {
  it('skips over-deep paths and flattens very deep trees without recursion', () => {
    const deepOk = Array(MAX_FIELD_PATH_DEPTH).fill('k').join('.');
    const tooDeep = `${deepOk}.x`;
    const nodes = buildTreeNodes([field('a.b'), field(tooDeep), field(deepOk)]);
    const lines = flattenTreeToLines(nodes);
    expect(lines.some((l) => l.kind === 'leaf' && l.field.path === tooDeep)).toBe(false);
    expect(lines.filter((l) => l.kind === 'open-object')).toHaveLength(MAX_FIELD_PATH_DEPTH);
    expect(lines[0].kind).toBe('open-root');
    expect(lines[lines.length - 1].kind).toBe('close-root');
  });

  it('keeps comma and order semantics', () => {
    const lines = flattenTreeToLines(buildTreeNodes([field('a.b'), field('a.c'), field('d')]));
    const kinds = lines.map((l) => l.kind);
    expect(kinds).toEqual([
      'open-root', 'open-object', 'leaf', 'leaf', 'close-object', 'leaf', 'close-root',
    ]);
    const close = lines.find((l) => l.kind === 'close-object');
    expect(close && close.kind === 'close-object' && close.hasComma).toBe(true);
  });
});

describe('tokenizeJson number scanning', () => {
  it('tokenizes numbers with fraction and exponent', () => {
    const tokens = tokenizeJson('[1, -2.5, 3e+4, 5E-2, 6e]').filter((t) => t.type === 'number');
    expect(tokens.map((t) => t.text)).toEqual(['1', '-2.5', '3e+4', '5E-2', '6']);
  });

  it('tokenizes literals and honors token limits', () => {
    const tokens = tokenizeJson('{"a": true, "b": null}');
    expect(tokens.map((t) => t.type)).toContain('boolean');
    expect(tokens.map((t) => t.type)).toContain('null');
    expect(tokenizeJson('[1,2,3,4]', 2)).toHaveLength(2);
  });
});

describe('mappingHelpers slot columns', () => {
  const base: FieldMappingRule = { ...createDefaultRule('a'), source_columns: ['X'] };
  it('updates, appends, removes', () => {
    expect(updateSlotColumn(base, 0, 'Y').source_columns).toEqual(['Y']);
    expect(updateSlotColumn(base, 0, '').source_columns).toEqual([]);
    expect(appendSlotColumn(base).source_columns).toEqual(['X', '']);
    expect(appendSlotColumn(createDefaultRule('a')).source_columns).toEqual(['', '']);
    expect(removeSlotColumn(appendSlotColumn(base), 1).source_columns).toEqual(['X']);
  });
});

describe('tableCleanup helpers', () => {
  it('toggles manual rows and column rules', () => {
    const rules = createDefaultIgnoreRules();
    const added = toggleManualRowInRules(toggleManualRowInRules(rules, 5), 2);
    expect(added.manual_rows).toEqual([2, 5]);
    expect(toggleManualRowInRules(added, 2).manual_rows).toEqual([5]);
    const colRule: ColumnGarbageRule = { column: 'A', value: 'x', match_empty: false };
    const withRule = toggleColumnRuleInRules(rules, colRule);
    expect(withRule.column_rules).toHaveLength(1);
    expect(toggleColumnRuleInRules(withRule, colRule).column_rules).toHaveLength(0);
  });

  it('clamps popover position inside the viewport', () => {
    expect(computeClampedPopoverPosition({ left: -50, bottom: 10 }, { width: 1000, height: 800 })).toEqual({
      top: 16,
      left: 12,
    });
    expect(computeClampedPopoverPosition({ left: 990, bottom: 790 }, { width: 1000, height: 800 })).toEqual({
      top: 570,
      left: 704,
    });
  });
});

describe('resolveNextPage', () => {
  it('resolves values and updater functions', () => {
    expect(resolveNextPage(3, 1)).toBe(3);
    expect(resolveNextPage((p) => p + 1, 4)).toBe(5);
  });
});

describe('useUploadTablesState size guard', () => {
  it('rejects .xlsx files over 25 MiB before uploading', async () => {
    const { renderHook, act } = await import('@testing-library/react');
    const { useUploadTablesState, MAX_XLSX_UPLOAD_BYTES } = await import('../hooks/useUploadTablesState');
    const { apiClient } = await import('../api/client');
    const spy = vi.spyOn(apiClient, 'uploadSourceFile');
    const { result } = renderHook(() =>
      useUploadTablesState({
        uploadedFiles: [],
        selectedTables: [],
        onUploadedFilesChange: vi.fn(),
        onSelectedTablesChange: vi.fn(),
      }),
    );
    const big = new File(['x'], 'big.xlsx');
    Object.defineProperty(big, 'size', { value: MAX_XLSX_UPLOAD_BYTES + 1 });
    await act(async () => {
      await result.current.handleFiles([big]);
    });
    expect(spy).not.toHaveBeenCalled();
    expect(result.current.error).toMatch(/25 MiB/);
    spy.mockRestore();
  });
});
