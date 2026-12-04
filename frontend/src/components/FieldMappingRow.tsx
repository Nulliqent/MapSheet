import { AlertCircle, AlertTriangle } from 'lucide-react';
import type {
  FieldErrorSummary,
  FieldMappingRule,
  TargetField,
} from '../types/domain';
import { formatSampleValue, getNestedValue, typeBadgeStyles } from '../utils/mappingHelpers';
import { FieldTransformOptions } from './FieldTransformOptions';
import { SourceColumnSlots } from './SourceColumnSlots';

interface FieldMappingRowProps {
  field: TargetField;
  rule: FieldMappingRule;
  sourceHeaders: string[];
  sampleRecord: Record<string, unknown> | undefined;
  fieldError: FieldErrorSummary | undefined;
  loadingPreview: boolean;
  hasPreview: boolean;
  onUpdateRule: (targetPath: string, updater: (prev: FieldMappingRule) => FieldMappingRule) => void;
}

export function FieldMappingRow({
  field,
  rule,
  sourceHeaders,
  sampleRecord,
  fieldError,
  loadingPreview,
  hasPreview,
  onUpdateRule,
}: FieldMappingRowProps) {
  const badge = typeBadgeStyles(field.type);
  const formattedSample = formatSampleValue(getNestedValue(sampleRecord, field.path));
  const missingCols = rule.use_constant
    ? []
    : rule.source_columns.filter((col) => col !== '' && !sourceHeaders.includes(col));

  return (
    <tr
      data-testid={`mapping-row-${field.path}`}
      className="border-b last:border-b-0 align-middle transition-colors duration-150"
      style={{ borderColor: 'var(--ms-border)' }}
    >
      <td className="px-3 py-2.5 align-top">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="ms-mono text-xs font-semibold" style={{ color: 'var(--ms-fg)' }}>
            {field.path}
          </span>
          {field.required && (
            <span
              className="rounded px-1 py-0.5 text-[10px] font-semibold"
              style={{ backgroundColor: 'var(--ms-danger-soft)', color: 'var(--ms-danger)' }}
              title="Required field"
            >
              REQ
            </span>
          )}
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          <span
            className="ms-mono rounded px-1.5 py-0.5 text-[10px] font-medium"
            style={{ backgroundColor: badge.bg, color: badge.fg }}
          >
            {field.type}
          </span>
          {field.default !== null && field.default !== '' && (
            <span className="ms-mono text-[10px]" style={{ color: 'var(--ms-fg-muted)' }}>
              schema def: {String(field.default)}
            </span>
          )}
        </div>
      </td>

      <td className="px-3 py-2.5 align-top">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-label={`Use constant for ${field.path}`}
            aria-pressed={rule.use_constant}
            onClick={() =>
              onUpdateRule(field.path, (prev) => ({ ...prev, use_constant: !prev.use_constant }))
            }
            className="inline-flex h-7 items-center rounded border px-2 text-[11px] font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: rule.use_constant
                ? 'var(--ms-primary-soft)'
                : 'var(--ms-surface-subtle)',
              borderColor: rule.use_constant ? 'var(--ms-primary)' : 'var(--ms-border)',
              color: rule.use_constant ? 'var(--ms-primary)' : 'var(--ms-fg-muted)',
            }}
          >
            {rule.use_constant ? 'Constant' : 'Columns'}
          </button>

          {rule.use_constant ? (
            <input
              type="text"
              aria-label={`Constant value for ${field.path}`}
              value={rule.constant_value === null ? '' : String(rule.constant_value)}
              onChange={(e) =>
                onUpdateRule(field.path, (prev) => ({ ...prev, constant_value: e.target.value }))
              }
              placeholder="Constant value..."
              className="ms-mono h-7 w-44 rounded border px-2 text-xs"
              style={{
                backgroundColor: 'var(--ms-ground)',
                borderColor: 'var(--ms-border-strong)',
                color: 'var(--ms-fg)',
              }}
            />
          ) : (
            <SourceColumnSlots
              fieldPath={field.path}
              rule={rule}
              sourceHeaders={sourceHeaders}
              onUpdateRule={onUpdateRule}
            />
          )}

          <FieldTransformOptions
            fieldPath={field.path}
            fieldType={field.type}
            rule={rule}
            onUpdateRule={onUpdateRule}
          />
        </div>

        {missingCols.length > 0 && (
          <div
            data-testid={`missing-col-warning-${field.path}`}
            className="mt-1.5 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
            style={{
              backgroundColor: 'var(--ms-danger-soft)',
              borderColor: 'var(--ms-danger)',
              color: 'var(--ms-danger)',
            }}
          >
            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              Missing source column: <span className="ms-mono">{missingCols.join(', ')}</span>
            </span>
          </div>
        )}
      </td>

      <td className="px-3 py-2.5 align-top">
        <div className="flex flex-col gap-1">
          <span
            data-testid={`sample-value-${field.path}`}
            className={`ms-mono text-xs break-all ${formattedSample.isNull ? 'italic' : ''}`}
            style={{ color: formattedSample.isNull ? 'var(--ms-fg-muted)' : 'var(--ms-fg)' }}
          >
            {loadingPreview && !hasPreview ? '…' : formattedSample.text}
          </span>

          {fieldError && (
            <span
              data-testid={`error-pill-${field.path}`}
              title={fieldError.sample_message}
              className="ms-mono inline-flex w-fit items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor: 'var(--ms-danger-soft)',
                borderColor: 'var(--ms-danger)',
                color: 'var(--ms-danger)',
              }}
            >
              <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                ERR:{' '}
                {fieldError.sample_raw_value === null || fieldError.sample_raw_value === undefined
                  ? 'missing'
                  : `"${String(fieldError.sample_raw_value)}"`}{' '}
                ({fieldError.count} {fieldError.count === 1 ? 'row' : 'rows'})
              </span>
            </span>
          )}
        </div>
      </td>
    </tr>
  );
}
