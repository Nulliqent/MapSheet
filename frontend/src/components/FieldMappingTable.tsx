import type {
  FieldErrorSummary,
  FieldMappingRule,
  TargetField,
} from '../types/domain';
import { getSafeFieldError } from '../utils/mappingHelpers';
import { FieldMappingRow } from './FieldMappingRow';

interface FieldMappingTableProps {
  fields: TargetField[];
  sourceHeaders: string[];
  getRuleForField: (field: TargetField) => FieldMappingRule;
  onUpdateRule: (targetPath: string, updater: (prev: FieldMappingRule) => FieldMappingRule) => void;
  sampleRecord: Record<string, unknown> | undefined;
  fieldErrorSummary: Record<string, FieldErrorSummary>;
  loadingPreview: boolean;
  hasPreview: boolean;
}

export function FieldMappingTable({
  fields,
  sourceHeaders,
  getRuleForField,
  onUpdateRule,
  sampleRecord,
  fieldErrorSummary,
  loadingPreview,
  hasPreview,
}: FieldMappingTableProps) {
  return (
    <div
      className="rounded-md border overflow-x-auto"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <table className="w-full min-w-[40rem] border-collapse text-left">
        <thead>
          <tr
            className="border-b text-[11px] font-semibold uppercase tracking-wider"
            style={{
              backgroundColor: 'var(--ms-surface-subtle)',
              borderColor: 'var(--ms-border)',
              color: 'var(--ms-fg-muted)',
            }}
          >
            <th className="px-3 py-2 w-56">Target Schema Field</th>
            <th className="px-3 py-2">Inline Transform Pipeline</th>
            <th className="px-3 py-2 w-56">Live Sample Preview (Row 1)</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((field) => (
            <FieldMappingRow
              key={field.path}
              field={field}
              rule={getRuleForField(field)}
              sourceHeaders={sourceHeaders}
              sampleRecord={sampleRecord}
              fieldError={getSafeFieldError(fieldErrorSummary, field.path)}
              loadingPreview={loadingPreview}
              hasPreview={hasPreview}
              onUpdateRule={onUpdateRule}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
