import { AlertCircle } from 'lucide-react';
import type {
  FieldErrorSummary,
  FieldMappingRule,
  TargetField,
} from '../types/domain';
import { formatJsonSample } from '../utils/jsonTree';
import { getNestedValue, typeBadgeStyles } from '../utils/mappingHelpers';
import { JsonTreeIndentGuides, JsonTreeLineGutter } from './JsonTreeLineGutter';
import { JsonTreeSourceControls } from './JsonTreeSourceControls';
import { JsonTreeTransformPills } from './JsonTreeTransformPills';

interface JsonTreeLeafRowProps {
  lineNumber: number;
  depth: number;
  keyName: string;
  field: TargetField;
  hasComma: boolean;
  rule: FieldMappingRule;
  sourceHeaders: string[];
  sampleRecord: Record<string, unknown> | undefined;
  fieldError: FieldErrorSummary | undefined;
  loadingPreview: boolean;
  hasPreview: boolean;
  onUpdateRule: (
    targetPath: string,
    updater: (prev: FieldMappingRule) => FieldMappingRule,
  ) => void;
}

export function JsonTreeLeafRow({
  lineNumber,
  depth,
  keyName,
  field,
  hasComma,
  rule,
  sourceHeaders,
  sampleRecord,
  fieldError,
  loadingPreview,
  hasPreview,
  onUpdateRule,
}: JsonTreeLeafRowProps) {
  const badge = typeBadgeStyles(field.type);
  const formattedSample = formatJsonSample(getNestedValue(sampleRecord, field.path));

  return (
    <div
      data-testid={`json-tree-leaf-${field.path}`}
      className="flex items-stretch min-h-9 border-y border-transparent transition-colors duration-150"
      style={{
        backgroundColor: fieldError ? 'var(--ms-danger-soft)' : undefined,
      }}
    >
      <JsonTreeLineGutter lineNumber={lineNumber} />

      <div className="flex flex-1 min-w-0 items-stretch justify-between gap-3 px-3">
        <div className="flex flex-wrap items-center gap-1.5 py-1.5 min-w-0">
          <JsonTreeIndentGuides depth={depth} />

          <span className="ms-mono inline-flex items-center gap-1 text-xs shrink-0">
            <span className="font-semibold" style={{ color: 'var(--ms-primary)' }}>
              &quot;{keyName}&quot;
            </span>
            <span style={{ color: 'var(--ms-fg-muted)' }}>:</span>
          </span>

          <span
            className="ms-mono rounded px-1.5 py-0.5 text-[10px] font-medium shrink-0"
            style={{ backgroundColor: badge.bg, color: badge.fg }}
          >
            {field.type}
          </span>
          {field.required && (
            <span
              className="rounded px-1 py-0.5 text-[10px] font-semibold shrink-0"
              style={{
                backgroundColor: 'var(--ms-danger-soft)',
                color: 'var(--ms-danger)',
              }}
              title="Required field"
            >
              REQ
            </span>
          )}

          <button
            type="button"
            aria-label={`Use constant for ${field.path}`}
            aria-pressed={rule.use_constant}
            onClick={() =>
              onUpdateRule(field.path, (prev) => ({
                ...prev,
                use_constant: !prev.use_constant,
              }))
            }
            className="rounded border px-1.5 py-0.5 text-[11px] font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: rule.use_constant
                ? 'var(--ms-primary-soft)'
                : 'var(--ms-surface-subtle)',
              borderColor: rule.use_constant ? 'var(--ms-primary)' : 'var(--ms-border)',
              color: rule.use_constant ? 'var(--ms-primary)' : 'var(--ms-fg-muted)',
            }}
          >
            {rule.use_constant ? 'Const' : 'Col'}
          </button>

          <JsonTreeSourceControls
            fieldPath={field.path}
            rule={rule}
            sourceHeaders={sourceHeaders}
            onUpdateRule={onUpdateRule}
          />

          <JsonTreeTransformPills
            fieldPath={field.path}
            fieldType={field.type}
            rule={rule}
            onUpdateRule={onUpdateRule}
          />
        </div>

        <div className="flex items-center gap-2 py-1.5 shrink-0">
          <span
            className="ms-mono text-[11px]"
            style={{ color: 'var(--ms-fg-muted)' }}
            aria-hidden="true"
          >
            //
          </span>
          <span
            data-testid={`sample-value-${field.path}`}
            className={`ms-mono text-xs font-medium ${formattedSample.isNull ? 'italic' : ''}`}
            style={{
              color: formattedSample.isNull ? 'var(--ms-fg-muted)' : 'var(--ms-success)',
            }}
          >
            {loadingPreview && !hasPreview ? '…' : formattedSample.text}
          </span>

          {fieldError && (
            <span
              data-testid={`error-pill-${field.path}`}
              title={fieldError.sample_message}
              className="ms-mono inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor: 'var(--ms-danger-soft)',
                borderColor: 'var(--ms-danger)',
                color: 'var(--ms-danger)',
              }}
            >
              <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                ERR:{' '}
                {fieldError.sample_raw_value === null ||
                fieldError.sample_raw_value === undefined
                  ? 'missing'
                  : `"${String(fieldError.sample_raw_value)}"`}{' '}
                ({fieldError.count} {fieldError.count === 1 ? 'row' : 'rows'})
              </span>
            </span>
          )}

          {hasComma && (
            <span
              className="ms-mono text-xs font-semibold"
              style={{ color: 'var(--ms-fg-muted)' }}
            >
              ,
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
