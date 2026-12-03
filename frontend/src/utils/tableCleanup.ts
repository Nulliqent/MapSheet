import type {
  ColumnGarbageRule,
  IgnoredReasonType,
  MergeAction,
  MergedRegion,
  MergeFillRules,
  RawPreviewRow,
  RowIgnoreRules,
} from '../types/domain';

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

export function parseRowRanges(spec: string | undefined): Set<number> {
  const result = new Set<number>();
  if (!spec) return result;
  for (const part of spec.split(',')) {
    const token = part.trim();
    if (!token) continue;
    if (token.includes('-')) {
      const [startStr, endStr] = token.split('-', 2);
      const start = Number.parseInt(startStr.trim(), 10);
      const end = Number.parseInt(endStr.trim(), 10);
      if (!Number.isNaN(start) && !Number.isNaN(end) && start >= 1 && end >= start) {
        const cappedEnd = Math.min(end, start + 10000);
        for (let r = start; r <= cappedEnd; r += 1) {
          result.add(r);
        }
      }
    } else {
      const val = Number.parseInt(token, 10);
      if (!Number.isNaN(val) && val >= 1) {
        result.add(val);
      }
    }
  }
  return result;
}

export function resolveMergeAction(
  region: MergedRegion,
  rules: MergeFillRules | undefined,
): MergeAction {
  if (!rules) return 'unconfirmed';
  if (rules.region_overrides && region.id in rules.region_overrides) {
    return rules.region_overrides[region.id];
  }
  if (region.column_header && rules.column_overrides && region.column_header in rules.column_overrides) {
    return rules.column_overrides[region.column_header];
  }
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
    if (resolveMergeAction(region, rules) === 'unconfirmed') {
      if (region.direction === 'horizontal') {
        horizontal += 1;
      } else {
        vertical += 1;
      }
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

export function evaluatePreviewRows(
  rawRows: RawPreviewRow[],
  headerRow: number,
  headers: string[],
  mergedRegions: MergedRegion[],
  mergeRules: MergeFillRules,
  ignoreRules: RowIgnoreRules,
  maxColumns: number,
): EvaluatedRow[] {
  const explicitManual = new Set(ignoreRules.manual_rows);
  const rangeManual = parseRowRanges(ignoreRules.manual_ranges);

  // Build quick lookup of cell -> region
  const findRegion = (rowNum: number, colNum1Based: number): MergedRegion | null => {
    for (const region of mergedRegions) {
      if (
        rowNum >= region.min_row &&
        rowNum <= region.max_row &&
        colNum1Based >= region.min_col &&
        colNum1Based <= region.max_col
      ) {
        return region;
      }
    }
    return null;
  };

  return rawRows.map((row) => {
    const isDataRow = row.row_number > headerRow;
    let horizontalIgnoreRegion: MergedRegion | null = null;

    const evaluatedCells: EvaluatedCellMeta[] = Array.from({ length: maxColumns }).map((_, colIdx) => {
      const colNum = colIdx + 1;
      const rawVal = colIdx < row.cells.length ? row.cells[colIdx] : null;
      const region = isDataRow ? findRegion(row.row_number, colNum) : null;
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

    if (!isDataRow) {
      return {
        row_number: row.row_number,
        cells: evaluatedCells,
        ignored: false,
        reason_type: null,
        reason_label: null,
        matched_rule: null,
        is_manual_range: false,
        is_manual_explicit: false,
      };
    }

    const effectiveValues = evaluatedCells.map((c) => c.value);
    const isExplicit = explicitManual.has(row.row_number);
    const isRange = rangeManual.has(row.row_number);

    if (isBlankCells(effectiveValues)) {
      return {
        row_number: row.row_number,
        cells: evaluatedCells,
        ignored: true,
        reason_type: 'blank',
        reason_label: 'Blank row',
        matched_rule: null,
        is_manual_range: isRange,
        is_manual_explicit: isExplicit,
      };
    }

    if (horizontalIgnoreRegion) {
      const region = horizontalIgnoreRegion as MergedRegion;
      return {
        row_number: row.row_number,
        cells: evaluatedCells,
        ignored: true,
        reason_type: 'horizontal_merge',
        reason_label: `Merged banner (${region.id})`,
        matched_rule: null,
        is_manual_range: isRange,
        is_manual_explicit: isExplicit,
      };
    }

    if (isExplicit || isRange) {
      return {
        row_number: row.row_number,
        cells: evaluatedCells,
        ignored: true,
        reason_type: 'manual',
        reason_label: 'Manual',
        matched_rule: null,
        is_manual_range: isRange,
        is_manual_explicit: isExplicit,
      };
    }

    for (const rule of ignoreRules.column_rules) {
      const colIdx = headers.indexOf(rule.column);
      if (colIdx < 0 || colIdx >= evaluatedCells.length) continue;
      const cellInfo = normalizeCellText(evaluatedCells[colIdx].value);
      const targetTrimmed = rule.value.trim();
      if (rule.match_empty || targetTrimmed === '') {
        if (cellInfo.isEmpty) {
          return {
            row_number: row.row_number,
            cells: evaluatedCells,
            ignored: true,
            reason_type: 'column_rule',
            reason_label: `Column rule: ${rule.column} = (empty)`,
            matched_rule: rule,
            is_manual_range: false,
            is_manual_explicit: false,
          };
        }
      } else if (!cellInfo.isEmpty && cellInfo.normalized === targetTrimmed.toLowerCase()) {
        return {
          row_number: row.row_number,
          cells: evaluatedCells,
          ignored: true,
          reason_type: 'column_rule',
          reason_label: `Column rule: ${rule.column} = "${targetTrimmed}"`,
          matched_rule: rule,
          is_manual_range: false,
          is_manual_explicit: false,
        };
      }
    }

    return {
      row_number: row.row_number,
      cells: evaluatedCells,
      ignored: false,
      reason_type: null,
      reason_label: null,
      matched_rule: null,
      is_manual_range: false,
      is_manual_explicit: false,
    };
  });
}
