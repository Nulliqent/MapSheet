import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import type { PreviewRowMeta, TargetField, TransformError } from '../types/domain';
import { formatCellValue, getNestedValue } from '../utils/jsonPreview';

interface OutputRecordsTableProps {
  fields: TargetField[];
  records: Record<string, unknown>[];
  rowMeta: PreviewRowMeta[];
  startIndex: number;
  loading: boolean;
  hasPreview: boolean;
  onlyErrors: boolean;
}

export function OutputRecordsTable({
  fields,
  records,
  rowMeta,
  startIndex,
  loading,
  hasPreview,
  onlyErrors,
}: OutputRecordsTableProps) {
  if (loading && !hasPreview) {
    return (
      <div
        className="flex h-40 items-center justify-center gap-2 text-xs"
        style={{ color: 'var(--ms-fg-muted)' }}
      >
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        <span>Combining Source Tables…</span>
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div
        className="flex h-40 items-center justify-center text-xs"
        style={{ color: 'var(--ms-fg-muted)' }}
      >
        {onlyErrors
          ? 'No invalid Output Records found.'
          : 'No Output Records produced from the selected Source Tables.'}
      </div>
    );
  }

  return (
    <table className="w-full border-collapse text-left text-xs">
      <thead className="sticky top-0 z-10">
        <tr
          style={{
            backgroundColor: 'var(--ms-surface-subtle)',
            borderBottom: '1px solid var(--ms-border)',
          }}
        >
          <th
            className="whitespace-nowrap border-r px-3 py-2 font-semibold"
            style={{
              borderColor: 'var(--ms-border)',
              color: 'var(--ms-fg-muted)',
            }}
          >
            Source
          </th>
          {fields.map((field) => (
            <th
              key={field.path}
              className="whitespace-nowrap border-r px-3 py-2 font-semibold ms-mono"
              style={{
                borderColor: 'var(--ms-border)',
                color: 'var(--ms-fg)',
              }}
            >
              {field.path}
              {field.required && (
                <span style={{ color: 'var(--ms-danger)' }} aria-label="required">
                  *
                </span>
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {records.map((record, rowIdx) => {
          const meta = rowMeta[rowIdx];
          const isValid = meta ? meta.is_valid : true;
          const rowKey = meta
            ? `${meta.table_id}::${meta.row_number}`
            : `record-${JSON.stringify(record)}`;
          const errorByPath = new Map<string, TransformError>();
          if (meta) {
            for (const err of meta.errors) {
              errorByPath.set(err.target_path, err);
            }
          }

          return (
            <tr
              key={rowKey}
              style={{
                backgroundColor: isValid ? 'var(--ms-surface)' : 'var(--ms-danger-soft)',
                borderBottom: '1px solid var(--ms-border)',
              }}
            >
              <td
                className="whitespace-nowrap border-r px-3 py-1.5 ms-mono text-[11px]"
                style={{
                  borderColor: 'var(--ms-border)',
                  borderLeft: isValid
                    ? '3px solid transparent'
                    : '3px solid var(--ms-danger)',
                  color: 'var(--ms-fg-muted)',
                }}
              >
                <div className="flex items-center gap-1.5">
                  {isValid ? (
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--ms-success)' }}
                      aria-label="Valid row"
                    />
                  ) : (
                    <AlertCircle
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--ms-danger)' }}
                      aria-label="Invalid row"
                    />
                  )}
                  {meta ? (
                    <span title={`${meta.source_file} · ${meta.sheet} · Row ${meta.row_number}`}>
                      {meta.sheet} #{meta.row_number}
                    </span>
                  ) : (
                    <span>#{startIndex + rowIdx}</span>
                  )}
                </div>
              </td>

              {fields.map((field) => {
                const cellValue = getNestedValue(record, field.path);
                const cellError = errorByPath.get(field.path);
                const formatted = formatCellValue(cellValue);
                const isNullish = cellValue === null || cellValue === undefined;

                if (cellError) {
                  return (
                    <td
                      key={field.path}
                      data-testid={`invalid-cell-${rowIdx}-${field.path}`}
                      title={cellError.message}
                      className="max-w-[220px] truncate border-r px-3 py-1.5 ms-mono"
                      style={{
                        borderColor: 'var(--ms-danger)',
                        backgroundColor: 'var(--ms-danger-soft)',
                        color: 'var(--ms-danger)',
                      }}
                    >
                      <span className="inline-flex items-center gap-1 font-medium">
                        <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{formatted}</span>
                      </span>
                    </td>
                  );
                }

                return (
                  <td
                    key={field.path}
                    title={formatted}
                    className="max-w-[220px] truncate border-r px-3 py-1.5 ms-mono"
                    style={{
                      borderColor: 'var(--ms-border)',
                      color: isNullish ? 'var(--ms-fg-muted)' : 'var(--ms-fg)',
                      fontStyle: isNullish ? 'italic' : 'normal',
                    }}
                  >
                    {formatted}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
