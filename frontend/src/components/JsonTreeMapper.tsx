import { useMemo } from 'react';
import type {
  FieldErrorSummary,
  FieldMappingRule,
  TargetField,
} from '../types/domain';
import { buildTreeNodes, flattenTreeToLines, getTreeLineKey } from '../utils/jsonTree';
import { getSafeFieldError } from '../utils/mappingHelpers';
import { JsonTreeLeafRow } from './JsonTreeLeafRow';
import { JsonTreeStructureLine } from './JsonTreeStructureLine';

interface JsonTreeMapperProps {
  fields: TargetField[];
  sourceHeaders: string[];
  getRuleForField: (field: TargetField) => FieldMappingRule;
  onUpdateRule: (
    targetPath: string,
    updater: (prev: FieldMappingRule) => FieldMappingRule,
  ) => void;
  sampleRecord: Record<string, unknown> | undefined;
  fieldErrorSummary: Record<string, FieldErrorSummary>;
  loadingPreview: boolean;
  hasPreview: boolean;
}

export function JsonTreeMapper({
  fields,
  sourceHeaders,
  getRuleForField,
  onUpdateRule,
  sampleRecord,
  fieldErrorSummary,
  loadingPreview,
  hasPreview,
}: JsonTreeMapperProps) {
  const lines = useMemo(() => {
    const nodes = buildTreeNodes(fields);
    return flattenTreeToLines(nodes);
  }, [fields]);

  return (
    <div
      data-testid="json-tree-mapper"
      className="rounded-md border overflow-x-auto"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <div
        className="flex min-w-[40rem] items-center justify-between border-b px-3 py-2 text-[11px] font-semibold uppercase tracking-wider"
        style={{
          backgroundColor: 'var(--ms-surface-subtle)',
          borderColor: 'var(--ms-border)',
          color: 'var(--ms-fg-muted)',
        }}
      >
        <span>Output Record JSON Structure ({fields.length} fields)</span>
        <span className="ms-mono normal-case font-medium">Live Row 1 Preview</span>
      </div>

      <div className="min-w-[40rem] divide-y" style={{ borderColor: 'transparent' }}>
        {lines.map((line, index) => {
          const lineNumber = index + 1;
          const lineKey = getTreeLineKey(line);

          if (line.kind !== 'leaf') {
            return <JsonTreeStructureLine key={lineKey} line={line} lineNumber={lineNumber} />;
          }

          return (
            <JsonTreeLeafRow
              key={lineKey}
              lineNumber={lineNumber}
              depth={line.depth}
              keyName={line.key}
              field={line.field}
              hasComma={line.hasComma}
              rule={getRuleForField(line.field)}
              sourceHeaders={sourceHeaders}
              sampleRecord={sampleRecord}
              fieldError={getSafeFieldError(fieldErrorSummary, line.field.path)}
              loadingPreview={loadingPreview}
              hasPreview={hasPreview}
              onUpdateRule={onUpdateRule}
            />
          );
        })}
      </div>
    </div>
  );
}
