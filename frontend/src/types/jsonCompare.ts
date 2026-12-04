export type CompareTarget = 'baseline' | 'comparison';

export type CompareRecordStatus = 'identical' | 'changed' | 'added' | 'removed';

export type FieldDiffKind = 'added' | 'removed' | 'changed';

export interface FieldDiff {
  path: string;
  kind: FieldDiffKind;
  before: unknown;
  after: unknown;
}

export type CompareFilterMode = 'all' | 'changes' | 'identical';

export interface CompareOptions {
  ignoreKeyOrder: boolean;
}

export interface ComparedRecord {
  key: string;
  status: CompareRecordStatus;
  baseline: unknown;
  comparison: unknown;
  fieldDiffs: FieldDiff[];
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
  records: ComparedRecord[];
  depthExceeded: boolean;
}

export type ParsedJsonState =
  | { status: 'empty' }
  | { status: 'valid'; value: unknown }
  | { status: 'invalid'; error: string };
