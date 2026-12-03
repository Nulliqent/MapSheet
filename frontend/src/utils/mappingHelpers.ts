import type {
  FieldMappingRule,
  FieldType,
  MappingProfile,
  ProfileMatchResult,
  SelectedSourceTable,
} from '../types/domain';

export function createDefaultRule(targetPath: string): FieldMappingRule {
  return {
    target_path: targetPath,
    source_columns: [],
    separator: ' ',
    constant_value: null,
    use_constant: false,
    trim: true,
    casing: 'none',
    date_format: null,
    default_value: null,
  };
}

export function getNestedValue(record: Record<string, unknown> | undefined, path: string): unknown {
  if (!record) return undefined;
  const segments = path.split('.');
  let cursor: unknown = record;
  for (const seg of segments) {
    if (cursor === null || cursor === undefined || typeof cursor !== 'object') {
      return undefined;
    }
    cursor = (cursor as Record<string, unknown>)[seg];
  }
  return cursor;
}

export function formatSampleValue(value: unknown): { text: string; isNull: boolean } {
  if (value === null || value === undefined) {
    return { text: 'null', isNull: true };
  }
  if (typeof value === 'boolean') {
    return { text: value ? 'true' : 'false', isNull: false };
  }
  if (typeof value === 'object') {
    return { text: JSON.stringify(value), isNull: false };
  }
  return { text: String(value), isNull: false };
}

export function typeBadgeStyles(type: FieldType): { bg: string; fg: string } {
  switch (type) {
    case 'number':
      return { bg: 'var(--ms-primary-soft)', fg: 'var(--ms-primary)' };
    case 'boolean':
      return { bg: 'var(--ms-warning-soft)', fg: 'var(--ms-warning)' };
    case 'date':
      return { bg: 'var(--ms-success-soft)', fg: 'var(--ms-success)' };
    default:
      return { bg: 'var(--ms-surface-subtle)', fg: 'var(--ms-fg-muted)' };
  }
}

export function isRuleMapped(rule: FieldMappingRule): boolean {
  if (rule.use_constant) {
    return rule.constant_value !== null && String(rule.constant_value) !== '';
  }
  return rule.source_columns.some((c) => c !== '');
}

export function computeColumnDrift(
  activeTable: SelectedSourceTable | null,
  appliedProfile: MappingProfile | null,
  profileMatches: ProfileMatchResult[],
  selectedMatchId: string | null,
): { newColumnsSet: Set<string>; missingColumnsList: string[] } {
  if (!activeTable) {
    return { newColumnsSet: new Set<string>(), missingColumnsList: [] };
  }
  const actualSet = new Set(activeTable.headers);
  if (appliedProfile) {
    const expectedSet = new Set(appliedProfile.source_headers);
    const newCols = activeTable.headers.filter((h) => !expectedSet.has(h));
    const missingCols = appliedProfile.source_headers.filter((h) => !actualSet.has(h));
    return { newColumnsSet: new Set(newCols), missingColumnsList: missingCols };
  }
  const selectedMatch =
    profileMatches.find((m) => m.profile.id === selectedMatchId) ?? profileMatches[0] ?? null;
  if (selectedMatch) {
    return {
      newColumnsSet: new Set(selectedMatch.new_columns),
      missingColumnsList: selectedMatch.missing_columns,
    };
  }
  return { newColumnsSet: new Set<string>(), missingColumnsList: [] };
}

export interface KeyedColumnSlot {
  key: string;
  selectedCol: string;
  slotIndex: number;
}

export function buildKeyedColumnSlots(fieldPath: string, colSlots: string[]): KeyedColumnSlot[] {
  const counts = new Map<string, number>();
  return colSlots.map((selectedCol, slotIndex) => {
    const token = selectedCol || '__empty__';
    const occurrence = counts.get(token) ?? 0;
    counts.set(token, occurrence + 1);
    return {
      key: `${fieldPath}::${token}::${occurrence}`,
      selectedCol,
      slotIndex,
    };
  });
}
