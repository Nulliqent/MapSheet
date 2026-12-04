export type CompareTarget = 'baseline' | 'comparison';

export type CompareRecordStatus = 'identical' | 'changed' | 'added' | 'removed';

export type FieldDiffKind = 'added' | 'removed' | 'changed';

export type SortDirection = 'asc' | 'desc';

export interface FieldDiff {
  path: string;
  kind: FieldDiffKind;
  before: unknown;
  after: unknown;
}

export type CompareFilterMode = 'all' | 'changes' | 'identical';

export type CompareResultsViewMode = 'table' | 'json';

export interface CompareOptions {
  arrayPath: string | null;
  sortField: string;
  sortDirection: SortDirection;
  matchByKey: boolean;
  ignoreKeyOrder: boolean;
}

export interface ComparedRecord {
  key: string;
  status: CompareRecordStatus;
  baseline: unknown;
  comparison: unknown;
  fieldDiffs: FieldDiff[];
  duplicateWarning?: boolean;
  missingKey?: boolean;
}

export interface CompareCounts {
  identical: number;
  changed: number;
  added: number;
  removed: number;
}

export interface CompareResult {
  isIdentical: boolean;
  counts: CompareCounts;
  duplicateKeyCount: number;
  missingKeyCount: number;
  sortedBaseline: unknown;
  sortedComparison: unknown;
  records: ComparedRecord[];
  depthExceeded: boolean;
}

export type ParsedJsonState =
  | { status: 'empty' }
  | { status: 'valid'; value: unknown }
  | { status: 'invalid'; error: string };

export interface DiffReportRecord {
  key: string;
  status: CompareRecordStatus;
  duplicateWarning?: boolean;
  missingKey?: boolean;
  fieldDiffs: FieldDiff[];
}

export interface DiffReportPayload {
  generatedAt: string;
  baselineFilename: string | null;
  comparisonFilename: string | null;
  options: CompareOptions;
  isIdentical: boolean;
  depthExceeded: boolean;
  summary: CompareCounts & {
    totalRecords: number;
    duplicateKeyCount: number;
    missingKeyCount: number;
  };
  records: DiffReportRecord[];
}

export interface JsonCompareControlsSlice {
  arrayPaths: string[];
  arrayPath: string | null;
  compareKeys: string[];
  sortField: string;
  sortDirection: SortDirection;
  matchByKey: boolean;
  ignoreKeyOrder: boolean;
  canApplySort: boolean;
  onArrayPathChange: (path: string | null) => void;
  onSortFieldChange: (field: string) => void;
  onSortDirectionChange: (dir: SortDirection) => void;
  onMatchByKeyChange: (match: boolean) => void;
  onToggleIgnoreKeyOrder: (ignore: boolean) => void;
  onApplySortToEditors: () => void;
  onSwapTargets: () => void;
}

export interface JsonEditorPaneSlice {
  text: string;
  filename: string | null;
  parsed: ParsedJsonState;
  error: string | null;
}

export interface JsonCompareEditorsSlice {
  baseline: JsonEditorPaneSlice;
  comparison: JsonEditorPaneSlice;
  onUpdateText: (target: CompareTarget, text: string) => void;
  onLoadFile: (target: CompareTarget, file: File) => void;
  onFormat: (target: CompareTarget) => void;
  onMinify: (target: CompareTarget) => void;
  onSortKeys: (target: CompareTarget) => void;
  onClear: (target: CompareTarget) => void;
}

export interface JsonCompareResultsSlice {
  compareResult: CompareResult | null;
  filterMode: CompareFilterMode;
  resultsView: CompareResultsViewMode;
  sortedBaselineText: string;
  sortedComparisonText: string;
  sortedBaselineTruncated: boolean;
  sortedComparisonTruncated: boolean;
  sortedBaselineError: string | null;
  sortedComparisonError: string | null;
  pagedRecords: ComparedRecord[];
  page: number;
  totalPages: number;
  startRow: number;
  endRow: number;
  totalFilteredRows: number;
  copiedReport: boolean;
  exportError: string | null;
  onFilterModeChange: (mode: CompareFilterMode) => void;
  onResultsViewChange: (view: CompareResultsViewMode) => void;
  onPageChange: (nextPage: number) => void;
  onCopyDiffReport: () => void;
  onDownloadDiffReport: () => void;
  onDownloadSortedBaseline: () => void;
  onDownloadSortedComparison: () => void;
}
