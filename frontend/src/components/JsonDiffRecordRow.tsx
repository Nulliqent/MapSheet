import { useState } from 'react';
import type {
  ComparedRecord,
  CompareRecordStatus,
  FieldDiff,
} from '../types/jsonCompare';
import { FieldDiffList, MAX_VISIBLE_FIELD_DIFFS } from './FieldDiffList';

export { MAX_VISIBLE_FIELD_DIFFS } from './FieldDiffList';

interface JsonDiffRecordRowProps {
  record: ComparedRecord;
}

const STATUS_META: Record<
  CompareRecordStatus,
  { label: string; bg: string; fg: string }
> = {
  identical: {
    label: 'IDENTICAL',
    bg: 'var(--ms-success-soft)',
    fg: 'var(--ms-success)',
  },
  changed: {
    label: 'CHANGED',
    bg: 'var(--ms-warning-soft)',
    fg: 'var(--ms-warning)',
  },
  added: {
    label: 'ADDED IN B',
    bg: 'var(--ms-primary-soft)',
    fg: 'var(--ms-primary)',
  },
  removed: {
    label: 'REMOVED FROM B',
    bg: 'var(--ms-danger-soft)',
    fg: 'var(--ms-danger)',
  },
};

const WARNING_PILL_STYLE = {
  backgroundColor: 'var(--ms-warning-soft)',
  borderColor: 'var(--ms-warning)',
  color: 'var(--ms-warning)',
};

export function JsonDiffRecordRow({ record }: JsonDiffRecordRowProps) {
  const [expandedLimit, setExpandedLimit] = useState<{
    diffsRef: FieldDiff[];
    limit: number;
  }>({
    diffsRef: record.fieldDiffs,
    limit: MAX_VISIBLE_FIELD_DIFFS,
  });

  const visibleLimit =
    expandedLimit.diffsRef === record.fieldDiffs
      ? expandedLimit.limit
      : MAX_VISIBLE_FIELD_DIFFS;

  const meta = STATUS_META[record.status];

  const handleShowMore = () => {
    setExpandedLimit({
      diffsRef: record.fieldDiffs,
      limit: visibleLimit + MAX_VISIBLE_FIELD_DIFFS,
    });
  };

  return (
    <tr className="border-b align-top text-xs" style={{ borderColor: 'var(--ms-border)' }}>
      <td className="px-4 py-2.5 whitespace-nowrap">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            data-testid="diff-record-key"
            className="ms-mono font-semibold"
            style={{ color: 'var(--ms-fg)' }}
          >
            {record.key}
          </span>
          {record.duplicateWarning && (
            <span
              className="ms-mono rounded border px-1.5 py-0.5 text-[10px] font-semibold"
              style={WARNING_PILL_STYLE}
            >
              DUPLICATE KEY
            </span>
          )}
          {record.missingKey && (
            <span
              className="ms-mono rounded border px-1.5 py-0.5 text-[10px] font-semibold"
              style={WARNING_PILL_STYLE}
            >
              MISSING KEY
            </span>
          )}
        </div>
      </td>

      <td className="px-4 py-2.5 whitespace-nowrap">
        <div className="flex items-center gap-2">
          <span
            className="ms-mono rounded px-1.5 py-0.5 text-[10px] font-semibold"
            style={{ backgroundColor: meta.bg, color: meta.fg }}
          >
            {meta.label}
          </span>
          <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
            {record.fieldDiffs.length}{' '}
            {record.fieldDiffs.length === 1 ? 'difference' : 'differences'}
          </span>
        </div>
      </td>

      <td className="min-w-0 px-4 py-2.5">
        <FieldDiffList
          recordKey={record.key}
          fieldDiffs={record.fieldDiffs}
          visibleLimit={visibleLimit}
          onShowMore={handleShowMore}
        />
      </td>
    </tr>
  );
}
