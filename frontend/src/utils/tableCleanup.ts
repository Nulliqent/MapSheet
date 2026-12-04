import type {
  ColumnGarbageRule,
  IgnoredReasonType,
  MergeAction,
  MergedRegion,
  MergeFillRules,
  RawPreviewRow,
  RowIgnoreRules,
  SelectedSourceTable,
} from '../types/domain';
import {
  getSafeOwnValue,
  hasOwnKey,
  isPlainObject,
  isUnsafePathSegment,
  setSafeOwnProperty,
} from './jsonCompareSort';

export function createDefaultMergeRules(): MergeFillRules {
  return {
    default_vertical: 'unconfirmed',
    default_horizontal: 'unconfirmed',
    column_overrides: {},
    region_overrides: {},
  };
}

export function createDefaultIgnoreRules(): RowIgnoreRules {
  return {
    manual_rows: [],
    manual_ranges: '',
    column_rules: [],
  };
}

export function columnLetter(index: number): string {
  let n = index;
  let label = '';
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

export function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

export function ruleEquals(a: ColumnGarbageRule, b: ColumnGarbageRule): boolean {
  return (
    a.column === b.column &&
    Boolean(a.match_empty) === Boolean(b.match_empty) &&
    a.value.trim().toLowerCase() === b.value.trim().toLowerCase()
  );
}

export function parseRangeToken(token: string, out: Set<number>): void {
  if (!token) return;
  if (!token.includes('-')) {
    const val = Number.parseInt(token, 10);
    if (!Number.isNaN(val) && val >= 1) {
      out.add(val);
    }
    return;
  }
  const [startStr, endStr] = token.split('-', 2);
  const start = Number.parseInt(startStr.trim(), 10);
  const end = Number.parseInt(endStr.trim(), 10);
  if (Number.isNaN(start) || Number.isNaN(end) || start < 1 || end < start) {
    return;
  }
  const cappedEnd = Math.min(end, start + 10000);
  for (let r = start; r <= cappedEnd; r += 1) {
    out.add(r);
  }
}

export function parseRowRanges(spec: string | undefined): Set<number> {
  const result = new Set<number>();
  if (!spec) return result;
  for (const part of spec.split(',')) {
    parseRangeToken(part.trim(), result);
  }
  return result;
}

export type MergeOverrideAction = 'fill' | 'keep_blank' | 'ignore_row';
const VALID_MERGE_OVERRIDE_ACTIONS = new Set<string>(['fill', 'keep_blank', 'ignore_row']);

export function getSafeOverrideAction(
  overrides: Record<string, MergeOverrideAction> | undefined,
  key: string | null | undefined,
): MergeOverrideAction | undefined {
  if (!overrides || !isPlainObject(overrides) || !key || isUnsafePathSegment(key)) {
    return undefined;
  }
  if (!hasOwnKey(overrides, key)) {
    return undefined;
  }
  const value = getSafeOwnValue(overrides, key);
  if (typeof value === 'string' && VALID_MERGE_OVERRIDE_ACTIONS.has(value)) {
    return value as MergeOverrideAction;
  }
  return undefined;
}

export function sanitizeMergeOverrides(
  overrides: Record<string, MergeOverrideAction> | undefined,
): Record<string, MergeOverrideAction> {
  const clean: Record<string, MergeOverrideAction> = {};
  if (!overrides || !isPlainObject(overrides)) {
    return clean;
  }
  for (const key of Object.keys(overrides)) {
    if (isUnsafePathSegment(key)) continue;
    const action = getSafeOwnValue(overrides, key);
    if (typeof action === 'string' && VALID_MERGE_OVERRIDE_ACTIONS.has(action)) {
      setSafeOwnProperty(clean, key, action);
    }
  }
  return clean;
}

export function updateMergeOverrides(
  overrides: Record<string, MergeOverrideAction> | undefined,
  key: string,
  action: MergeOverrideAction | 'inherit',
): Record<string, MergeOverrideAction> {
  const next = sanitizeMergeOverrides(overrides);
  if (!key || isUnsafePathSegment(key)) {
    return next;
  }
  if (action === 'inherit') {
    const withoutKey: Record<string, MergeOverrideAction> = {};
    for (const existingKey of Object.keys(next)) {
      if (existingKey !== key) {
        setSafeOwnProperty(withoutKey, existingKey, getSafeOwnValue(next, existingKey));
      }
    }
    return withoutKey;
  }
  if (typeof action !== 'string' || !VALID_MERGE_OVERRIDE_ACTIONS.has(action)) {
    return next;
  }
  setSafeOwnProperty(next, key, action);
  return next;
}

export function getMergedColumnHeaders(mergedRegions: MergedRegion[]): string[] {
  return Array.from(
    new Set(
      mergedRegions
        .map((r) => r.column_header)
        .filter(
          (h): h is string => typeof h === 'string' && h.length > 0 && !isUnsafePathSegment(h),
        ),
    ),
  );
}

export function resolveMergeAction(
  region: MergedRegion,
  rules: MergeFillRules | undefined,
): MergeAction {
  if (!rules) return 'unconfirmed';
  const regionOverride = getSafeOverrideAction(rules.region_overrides, region.id);
  if (regionOverride) return regionOverride;
  const columnOverride = getSafeOverrideAction(rules.column_overrides, region.column_header);
  if (columnOverride) return columnOverride;
  if (region.direction === 'horizontal') {
    return rules.default_horizontal ?? 'unconfirmed';
  }
  return rules.default_vertical ?? 'unconfirmed';
}

export function countUnconfirmedMerges(
  regions: MergedRegion[] | undefined,
  rules: MergeFillRules | undefined,
): { total: number; vertical: number; horizontal: number } {
  if (!regions || regions.length === 0) {
    return { total: 0, vertical: 0, horizontal: 0 };
  }
  let vertical = 0;
  let horizontal = 0;
  for (const region of regions) {
    if (resolveMergeAction(region, rules) !== 'unconfirmed') continue;
    if (region.direction === 'horizontal') {
      horizontal += 1;
    } else {
      vertical += 1;
    }
  }
  return { total: vertical + horizontal, vertical, horizontal };
}

export function normalizeCellText(value: unknown): { isEmpty: boolean; normalized: string; display: string } {
  if (value === null || value === undefined) {
    return { isEmpty: true, normalized: '', display: '' };
  }
  const text = String(value).trim();
  if (text === '') {
    return { isEmpty: true, normalized: '', display: '' };
  }
  return { isEmpty: false, normalized: text.toLowerCase(), display: text };
}

export function isBlankCells(cells: unknown[]): boolean {
  for (const cell of cells) {
    if (cell === null || cell === undefined) continue;
    if (typeof cell === 'string' && cell.trim() === '') continue;
    return false;
  }
  return true;
}

export interface EvaluatedCellMeta {
  value: unknown;
  filledByMerge: boolean;
  mergeRegion: MergedRegion | null;
  mergeAction: MergeAction | null;
  isMergeAnchor: boolean;
}

export interface EvaluatedRow {
  row_number: number;
  cells: EvaluatedCellMeta[];
  ignored: boolean;
  reason_type: IgnoredReasonType | null;
  reason_label: string | null;
  matched_rule: ColumnGarbageRule | null;
  is_manual_range: boolean;
  is_manual_explicit: boolean;
}

export interface EvaluatePreviewRowsInput {
  rawRows: RawPreviewRow[];
  headerRow: number;
  headers: string[];
  mergedRegions: MergedRegion[];
  mergeRules: MergeFillRules;
  ignoreRules: RowIgnoreRules;
  maxColumns: number;
}

export function findRegionForCell(
  mergedRegions: MergedRegion[],
  rowNum: number,
  colNum1Based: number,
): MergedRegion | null {
  for (const region of mergedRegions) {
    const inRow = rowNum >= region.min_row && rowNum <= region.max_row;
    const inCol = colNum1Based >= region.min_col && colNum1Based <= region.max_col;
    if (inRow && inCol) {
      return region;
    }
  }
  return null;
}

interface EvaluatedCellsResult {
  cells: EvaluatedCellMeta[];
  horizontalIgnoreRegion: MergedRegion | null;
}

export function evaluateRowCells(
  row: RawPreviewRow,
  isDataRow: boolean,
  maxColumns: number,
  mergedRegions: MergedRegion[],
  mergeRules: MergeFillRules,
): EvaluatedCellsResult {
  let horizontalIgnoreRegion: MergedRegion | null = null;
  const cells: EvaluatedCellMeta[] = Array.from({ length: maxColumns }).map((_, colIdx) => {
    const colNum = colIdx + 1;
    const rawVal = colIdx < row.cells.length ? row.cells[colIdx] : null;
    const region = isDataRow ? findRegionForCell(mergedRegions, row.row_number, colNum) : null;
    if (!region) {
      return {
        value: rawVal,
        filledByMerge: false,
        mergeRegion: null,
        mergeAction: null,
        isMergeAnchor: false,
      };
    }
    const action = resolveMergeAction(region, mergeRules);
    const isAnchor = row.row_number === region.min_row && colNum === region.min_col;
    if (action === 'ignore_row') {
      horizontalIgnoreRegion = region;
    }
    if (action === 'fill' && !isAnchor) {
      return {
        value: region.anchor_value,
        filledByMerge: true,
        mergeRegion: region,
        mergeAction: action,
        isMergeAnchor: false,
      };
    }
    return {
      value: rawVal,
      filledByMerge: false,
      mergeRegion: region,
      mergeAction: action,
      isMergeAnchor: isAnchor,
    };
  });
  return { cells, horizontalIgnoreRegion };
}

interface MatchedColumnRuleResult {
  rule: ColumnGarbageRule;
  label: string;
}

export function findMatchingColumnRule(
  evaluatedCells: EvaluatedCellMeta[],
  headers: string[],
  columnRules: ColumnGarbageRule[],
): MatchedColumnRuleResult | null {
  for (const rule of columnRules) {
    const colIdx = headers.indexOf(rule.column);
    if (colIdx < 0 || colIdx >= evaluatedCells.length) continue;
    const cellInfo = normalizeCellText(evaluatedCells[colIdx].value);
    const targetTrimmed = rule.value.trim();
    const matchesEmpty = rule.match_empty || targetTrimmed === '';
    if (matchesEmpty && cellInfo.isEmpty) {
      return { rule, label: `Column rule: ${rule.column} = (empty)` };
    }
    if (!matchesEmpty && !cellInfo.isEmpty && cellInfo.normalized === targetTrimmed.toLowerCase()) {
      return { rule, label: `Column rule: ${rule.column} = "${targetTrimmed}"` };
    }
  }
  return null;
}

interface RowEvaluationContext {
  headerRow: number;
  headers: string[];
  mergedRegions: MergedRegion[];
  mergeRules: MergeFillRules;
  columnRules: ColumnGarbageRule[];
  explicitManual: Set<number>;
  rangeManual: Set<number>;
  maxColumns: number;
}

function makeEvaluatedRow(
  rowNumber: number,
  cells: EvaluatedCellMeta[],
  overrides: Partial<EvaluatedRow> | null = null,
): EvaluatedRow {
  return {
    row_number: rowNumber,
    cells,
    ignored: false,
    reason_type: null,
    reason_label: null,
    matched_rule: null,
    is_manual_range: false,
    is_manual_explicit: false,
    ...(overrides ?? {}),
  };
}

function resolveDataRowIgnoreOverrides(
  rowNumber: number,
  cells: EvaluatedCellMeta[],
  horizontalIgnoreRegion: MergedRegion | null,
  ctx: RowEvaluationContext,
): Partial<EvaluatedRow> | null {
  const isExplicit = ctx.explicitManual.has(rowNumber);
  const isRange = ctx.rangeManual.has(rowNumber);

  if (isBlankCells(cells.map((c) => c.value))) {
    return {
      ignored: true,
      reason_type: 'blank',
      reason_label: 'Blank row',
      is_manual_range: isRange,
      is_manual_explicit: isExplicit,
    };
  }
  if (horizontalIgnoreRegion) {
    return {
      ignored: true,
      reason_type: 'horizontal_merge',
      reason_label: `Merged banner (${horizontalIgnoreRegion.id})`,
      is_manual_range: isRange,
      is_manual_explicit: isExplicit,
    };
  }
  if (isExplicit || isRange) {
    return {
      ignored: true,
      reason_type: 'manual',
      reason_label: 'Manual',
      is_manual_range: isRange,
      is_manual_explicit: isExplicit,
    };
  }
  const matched = findMatchingColumnRule(cells, ctx.headers, ctx.columnRules);
  if (matched) {
    return {
      ignored: true,
      reason_type: 'column_rule',
      reason_label: matched.label,
      matched_rule: matched.rule,
    };
  }
  return null;
}

export function evaluateSingleRow(row: RawPreviewRow, ctx: RowEvaluationContext): EvaluatedRow {
  const isDataRow = row.row_number > ctx.headerRow;
  const { cells, horizontalIgnoreRegion } = evaluateRowCells(
    row,
    isDataRow,
    ctx.maxColumns,
    ctx.mergedRegions,
    ctx.mergeRules,
  );
  const overrides = isDataRow
    ? resolveDataRowIgnoreOverrides(row.row_number, cells, horizontalIgnoreRegion, ctx)
    : null;
  return makeEvaluatedRow(row.row_number, cells, overrides);
}

export function evaluatePreviewRows(input: EvaluatePreviewRowsInput): EvaluatedRow[] {
  const ctx: RowEvaluationContext = {
    headerRow: input.headerRow,
    headers: input.headers,
    mergedRegions: input.mergedRegions,
    mergeRules: input.mergeRules,
    columnRules: input.ignoreRules.column_rules,
    explicitManual: new Set(input.ignoreRules.manual_rows),
    rangeManual: parseRowRanges(input.ignoreRules.manual_ranges),
    maxColumns: input.maxColumns,
  };
  return input.rawRows.map((row) => evaluateSingleRow(row, ctx));
}

export interface PopoverRuleInfo {
  candidateRule: ColumnGarbageRule;
  isActive: boolean;
  matchingCount: number;
  displayValue: string;
}

export interface ComputePopoverRuleInfoInput {
  columnHeader: string;
  colIdx: number;
  rawValue: unknown;
  headerRow: number;
  evaluatedRows: EvaluatedRow[];
  activeColumnRules: ColumnGarbageRule[];
}

export function computePopoverRuleInfo({
  columnHeader,
  colIdx,
  rawValue,
  headerRow,
  evaluatedRows,
  activeColumnRules,
}: ComputePopoverRuleInfoInput): PopoverRuleInfo {
  const cellInfo = normalizeCellText(rawValue);
  const candidateRule: ColumnGarbageRule = {
    column: columnHeader,
    value: cellInfo.isEmpty ? '' : cellInfo.display,
    match_empty: cellInfo.isEmpty,
  };
  const isActive = activeColumnRules.some((r) => ruleEquals(r, candidateRule));
  let matchingCount = 0;
  for (const row of evaluatedRows) {
    if (row.row_number <= headerRow) continue;
    const cell = row.cells[colIdx];
    if (!cell) continue;
    const info = normalizeCellText(cell.value);
    const matches = candidateRule.match_empty
      ? info.isEmpty
      : !info.isEmpty && info.normalized === cellInfo.normalized;
    if (matches) matchingCount += 1;
  }
  return {
    candidateRule,
    isActive,
    matchingCount,
    displayValue: cellInfo.isEmpty ? '(empty)' : `"${cellInfo.display}"`,
  };
}

export function removeManualRowFromTables(
  tables: SelectedSourceTable[],
  tableId: string,
  rowNumber: number,
): SelectedSourceTable[] {
  return tables.map((table) => {
    if (table.id !== tableId) return table;
    const rules = table.ignore_rules ?? createDefaultIgnoreRules();
    return {
      ...table,
      ignore_rules: {
        ...rules,
        manual_rows: rules.manual_rows.filter((r) => r !== rowNumber),
      },
    };
  });
}

export function removeColumnRuleFromTables(
  tables: SelectedSourceTable[],
  tableId: string,
  ruleColumn: string,
  ruleValue: string | null | undefined,
): SelectedSourceTable[] {
  const targetVal = (ruleValue ?? '').trim().toLowerCase();
  return tables.map((table) => {
    if (table.id !== tableId) return table;
    const rules = table.ignore_rules ?? createDefaultIgnoreRules();
    return {
      ...table,
      ignore_rules: {
        ...rules,
        column_rules: rules.column_rules.filter((rule) => {
          if (rule.column !== ruleColumn) return true;
          const isRuleEmpty = rule.match_empty || rule.value.trim() === '';
          return targetVal === ''
            ? !isRuleEmpty
            : rule.value.trim().toLowerCase() !== targetVal;
        }),
      },
    };
  });
}

export function toggleManualRowInRules(
  rules: RowIgnoreRules | undefined,
  rowNumber: number,
): RowIgnoreRules {
  const base = rules ?? createDefaultIgnoreRules();
  const exists = base.manual_rows.includes(rowNumber);
  const nextManual = exists
    ? base.manual_rows.filter((r) => r !== rowNumber)
    : [...base.manual_rows, rowNumber].sort((a, b) => a - b);
  return { ...base, manual_rows: nextManual };
}

export function toggleColumnRuleInRules(
  rules: RowIgnoreRules | undefined,
  rule: ColumnGarbageRule,
): RowIgnoreRules {
  const base = rules ?? createDefaultIgnoreRules();
  const exists = base.column_rules.some((r) => ruleEquals(r, rule));
  const nextColumnRules = exists
    ? base.column_rules.filter((r) => !ruleEquals(r, rule))
    : [...base.column_rules, rule];
  return { ...base, column_rules: nextColumnRules };
}

export function setManualRangesInRules(
  rules: RowIgnoreRules | undefined,
  manualRanges: string,
): RowIgnoreRules {
  return { ...(rules ?? createDefaultIgnoreRules()), manual_ranges: manualRanges };
}

export function computeClampedPopoverPosition(
  rect: { left: number; bottom: number },
  viewport: { width: number; height: number },
): { top: number; left: number } {
  const left = Math.min(Math.max(12, rect.left), Math.max(12, viewport.width - 296));
  const top = Math.min(rect.bottom + 6, Math.max(12, viewport.height - 230));
  return { top, left };
}

export interface CellPopoverState {
  rowNumber: number;
  colIdx: number;
  columnHeader: string;
  rawValue: unknown;
  region: MergedRegion | null;
  top: number;
  left: number;
}

export interface BuildCellPopoverStateInput {
  rect: { left: number; bottom: number };
  viewport: { width: number; height: number };
  rowNumber: number;
  colIdx: number;
  headers: string[];
  rawValue: unknown;
  region: MergedRegion | null;
}

export function buildCellPopoverState({
  rect,
  viewport,
  rowNumber,
  colIdx,
  headers,
  rawValue,
  region,
}: BuildCellPopoverStateInput): CellPopoverState {
  const position = computeClampedPopoverPosition(rect, viewport);
  return {
    rowNumber,
    colIdx,
    columnHeader: headers[colIdx] ?? `Column ${colIdx + 1}`,
    rawValue,
    region,
    ...position,
  };
}

export function applyRegionOverrideToRules(
  mergeRules: MergeFillRules,
  regionId: string,
  action: MergeOverrideAction,
): MergeFillRules {
  if (!regionId || isUnsafePathSegment(regionId)) return mergeRules;
  return {
    ...mergeRules,
    region_overrides: updateMergeOverrides(mergeRules.region_overrides, regionId, action),
  };
}

