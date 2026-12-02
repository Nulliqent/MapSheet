import { useMemo } from 'react';
import { AlertCircle, AlertTriangle, Plus, X } from 'lucide-react';
import type {
  CasingMode,
  FieldErrorSummary,
  FieldMappingRule,
  FieldType,
  TargetField,
} from '../types/domain';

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

type TreeNode =
  | { kind: 'object'; key: string; fullPath: string; children: TreeNode[] }
  | { kind: 'leaf'; key: string; field: TargetField };

type TreeLine =
  | { kind: 'open-root'; depth: number }
  | { kind: 'close-root'; depth: number }
  | { kind: 'open-object'; depth: number; key: string; fullPath: string }
  | { kind: 'close-object'; depth: number; fullPath: string; hasComma: boolean }
  | { kind: 'leaf'; depth: number; key: string; field: TargetField; hasComma: boolean };

function buildTreeNodes(fields: TargetField[]): TreeNode[] {
  const root: TreeNode[] = [];

  for (const field of fields) {
    const segments = field.path.split('.').filter(Boolean);
    if (segments.length === 0) continue;

    let currentChildren = root;
    let prefix = '';

    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      const fullPath = prefix ? `${prefix}.${seg}` : seg;
      const isLast = i === segments.length - 1;

      if (isLast) {
        currentChildren.push({ kind: 'leaf', key: seg, field });
      } else {
        let branch = currentChildren.find(
          (n): n is Extract<TreeNode, { kind: 'object' }> =>
            n.kind === 'object' && n.key === seg,
        );
        if (!branch) {
          branch = { kind: 'object', key: seg, fullPath, children: [] };
          currentChildren.push(branch);
        }
        currentChildren = branch.children;
        prefix = fullPath;
      }
    }
  }

  return root;
}

function flattenTreeToLines(nodes: TreeNode[]): TreeLine[] {
  const lines: TreeLine[] = [{ kind: 'open-root', depth: 0 }];

  const walk = (list: TreeNode[], depth: number) => {
    list.forEach((node, index) => {
      const hasComma = index < list.length - 1;
      if (node.kind === 'object') {
        lines.push({
          kind: 'open-object',
          depth,
          key: node.key,
          fullPath: node.fullPath,
        });
        walk(node.children, depth + 1);
        lines.push({
          kind: 'close-object',
          depth,
          fullPath: node.fullPath,
          hasComma,
        });
      } else {
        lines.push({
          kind: 'leaf',
          depth,
          key: node.key,
          field: node.field,
          hasComma,
        });
      }
    });
  };

  walk(nodes, 1);
  lines.push({ kind: 'close-root', depth: 0 });
  return lines;
}

function getNestedValue(record: Record<string, unknown> | undefined, path: string): unknown {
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

function formatJsonSample(value: unknown): { text: string; isNull: boolean } {
  if (value === null || value === undefined) {
    return { text: 'null', isNull: true };
  }
  if (typeof value === 'string') {
    return { text: JSON.stringify(value), isNull: false };
  }
  if (typeof value === 'boolean' || typeof value === 'number') {
    return { text: String(value), isNull: false };
  }
  return { text: JSON.stringify(value), isNull: false };
}

function typeBadgeStyles(type: FieldType): { bg: string; fg: string } {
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

function IndentGuides({ depth }: { depth: number }) {
  if (depth <= 0) return null;
  return (
    <span className="inline-flex self-stretch shrink-0" aria-hidden="true">
      {Array.from({ length: depth }).map((_, idx) => (
        <span
          key={idx}
          className="inline-block w-5 self-stretch border-l"
          style={{ borderColor: 'var(--ms-border)' }}
        />
      ))}
    </span>
  );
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
      className="rounded-md border overflow-hidden"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      {/* Tree Header Bar */}
      <div
        className="flex items-center justify-between border-b px-3 py-2 text-[11px] font-semibold uppercase tracking-wider"
        style={{
          backgroundColor: 'var(--ms-surface-subtle)',
          borderColor: 'var(--ms-border)',
          color: 'var(--ms-fg-muted)',
        }}
      >
        <span>Output Record JSON Structure ({fields.length} fields)</span>
        <span className="ms-mono normal-case font-medium">Live Row 1 Preview</span>
      </div>

      {/* Numbered JSON Lines */}
      <div className="divide-y" style={{ borderColor: 'transparent' }}>
        {lines.map((line, index) => {
          const lineNumber = index + 1;

          if (line.kind === 'open-root' || line.kind === 'close-root') {
            return (
              <div
                key={`${line.kind}-${lineNumber}`}
                className="flex items-stretch min-h-8 text-xs"
              >
                <span
                  data-testid="json-tree-line-number"
                  className="ms-mono w-11 shrink-0 select-none border-r px-2.5 py-1.5 text-right text-[11px]"
                  style={{
                    backgroundColor: 'var(--ms-surface-subtle)',
                    borderColor: 'var(--ms-border)',
                    color: 'var(--ms-fg-muted)',
                  }}
                >
                  {lineNumber}
                </span>
                <div className="ms-mono flex items-center px-3 py-1 font-semibold" style={{ color: 'var(--ms-fg-muted)' }}>
                  {line.kind === 'open-root' ? '{' : '}'}
                </div>
              </div>
            );
          }

          if (line.kind === 'open-object') {
            return (
              <div
                key={`open-${line.fullPath}`}
                className="flex items-stretch min-h-8 text-xs"
              >
                <span
                  data-testid="json-tree-line-number"
                  className="ms-mono w-11 shrink-0 select-none border-r px-2.5 py-1.5 text-right text-[11px]"
                  style={{
                    backgroundColor: 'var(--ms-surface-subtle)',
                    borderColor: 'var(--ms-border)',
                    color: 'var(--ms-fg-muted)',
                  }}
                >
                  {lineNumber}
                </span>
                <div className="ms-mono flex items-stretch px-3">
                  <IndentGuides depth={line.depth} />
                  <div className="flex items-center gap-1 py-1">
                    <span className="font-semibold" style={{ color: 'var(--ms-primary)' }}>
                      &quot;{line.key}&quot;
                    </span>
                    <span style={{ color: 'var(--ms-fg-muted)' }}>: &#123;</span>
                  </div>
                </div>
              </div>
            );
          }

          if (line.kind === 'close-object') {
            return (
              <div
                key={`close-${line.fullPath}`}
                className="flex items-stretch min-h-8 text-xs"
              >
                <span
                  data-testid="json-tree-line-number"
                  className="ms-mono w-11 shrink-0 select-none border-r px-2.5 py-1.5 text-right text-[11px]"
                  style={{
                    backgroundColor: 'var(--ms-surface-subtle)',
                    borderColor: 'var(--ms-border)',
                    color: 'var(--ms-fg-muted)',
                  }}
                >
                  {lineNumber}
                </span>
                <div className="ms-mono flex items-stretch px-3">
                  <IndentGuides depth={line.depth} />
                  <div className="flex items-center py-1 font-semibold" style={{ color: 'var(--ms-fg-muted)' }}>
                    &#125;{line.hasComma ? ',' : ''}
                  </div>
                </div>
              </div>
            );
          }

          // Leaf line with inline mapping controls + live sample preview + error pill
          const { field } = line;
          const rule = getRuleForField(field);
          const badge = typeBadgeStyles(field.type);
          const colSlots = rule.source_columns.length > 0 ? rule.source_columns : [''];
          const rawSample = getNestedValue(sampleRecord, field.path);
          const formattedSample = formatJsonSample(rawSample);
          const fieldError = fieldErrorSummary[field.path];

          return (
            <div
              key={`leaf-${field.path}`}
              data-testid={`json-tree-leaf-${field.path}`}
              className="flex items-stretch min-h-9 border-y border-transparent transition-colors duration-150"
              style={{
                backgroundColor: fieldError ? 'var(--ms-danger-soft)' : undefined,
              }}
            >
              {/* Line Number Gutter */}
              <span
                data-testid="json-tree-line-number"
                className="ms-mono w-11 shrink-0 select-none border-r px-2.5 py-2 text-right text-[11px]"
                style={{
                  backgroundColor: 'var(--ms-surface-subtle)',
                  borderColor: 'var(--ms-border)',
                  color: 'var(--ms-fg-muted)',
                }}
              >
                {lineNumber}
              </span>

              {/* Indented JSON Key + Inline Pipeline + Sample Preview */}
              <div className="flex flex-1 min-w-0 items-stretch justify-between gap-3 px-3">
                <div className="flex flex-wrap items-center gap-1.5 py-1.5 min-w-0">
                  <IndentGuides depth={line.depth} />

                  {/* JSON Property Key */}
                  <span className="ms-mono inline-flex items-center gap-1 text-xs shrink-0">
                    <span className="font-semibold" style={{ color: 'var(--ms-primary)' }}>
                      &quot;{line.key}&quot;
                    </span>
                    <span style={{ color: 'var(--ms-fg-muted)' }}>:</span>
                  </span>

                  {/* Type & Required Badges */}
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

                  {/* Mode Toggle: Columns vs Constant */}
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

                  {rule.use_constant ? (
                    <input
                      type="text"
                      aria-label={`Constant value for ${field.path}`}
                      value={rule.constant_value === null ? '' : String(rule.constant_value)}
                      onChange={(e) =>
                        onUpdateRule(field.path, (prev) => ({
                          ...prev,
                          constant_value: e.target.value,
                        }))
                      }
                      placeholder="Constant value..."
                      className="ms-mono h-6 w-36 rounded border px-1.5 text-[11px]"
                      style={{
                        backgroundColor: 'var(--ms-ground)',
                        borderColor: 'var(--ms-border-strong)',
                        color: 'var(--ms-fg)',
                      }}
                    />
                  ) : (
                    <>
                      {colSlots.map((selectedCol, idx) => {
                        const isMissingCol =
                          selectedCol !== '' && !sourceHeaders.includes(selectedCol);
                        return (
                          <div key={idx} className="inline-flex items-center gap-1">
                            {idx > 0 && (
                              <span
                                className="text-[11px] font-semibold"
                                style={{ color: 'var(--ms-fg-muted)' }}
                              >
                                +
                              </span>
                            )}
                            <select
                              aria-label={`Source column ${idx + 1} for ${field.path}`}
                              value={selectedCol}
                              onChange={(e) => {
                                const val = e.target.value;
                                onUpdateRule(field.path, (prev) => {
                                  const nextCols =
                                    prev.source_columns.length > 0
                                      ? [...prev.source_columns]
                                      : [''];
                                  nextCols[idx] = val;
                                  if (nextCols.length === 1 && nextCols[0] === '') {
                                    return { ...prev, source_columns: [] };
                                  }
                                  return { ...prev, source_columns: nextCols };
                                });
                              }}
                              className="ms-mono h-6 rounded border px-1.5 text-[11px]"
                              style={{
                                backgroundColor: isMissingCol
                                  ? 'var(--ms-warning-soft)'
                                  : 'var(--ms-ground)',
                                borderColor: isMissingCol
                                  ? 'var(--ms-warning)'
                                  : 'var(--ms-border-strong)',
                                color: isMissingCol ? 'var(--ms-warning)' : 'var(--ms-fg)',
                              }}
                            >
                              <option value="">— Unmapped —</option>
                              {isMissingCol && (
                                <option value={selectedCol}>{selectedCol} (missing)</option>
                              )}
                              {sourceHeaders.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>

                            {isMissingCol && (
                              <span
                                data-testid={`json-tree-missing-col-${field.path}`}
                                title={`Missing source column: ${selectedCol}`}
                                className="inline-flex items-center gap-0.5 rounded border px-1 py-0.5 text-[10px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--ms-warning-soft)',
                                  borderColor: 'var(--ms-warning)',
                                  color: 'var(--ms-warning)',
                                }}
                              >
                                <AlertTriangle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span>missing</span>
                              </span>
                            )}

                            {idx > 0 && (
                              <button
                                type="button"
                                aria-label={`Remove column ${idx + 1} for ${field.path}`}
                                onClick={() =>
                                  onUpdateRule(field.path, (prev) => ({
                                    ...prev,
                                    source_columns: prev.source_columns.filter((_, i) => i !== idx),
                                  }))
                                }
                                className="flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
                                style={{
                                  borderColor: 'var(--ms-border)',
                                  color: 'var(--ms-fg-muted)',
                                }}
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        );
                      })}

                      <button
                        type="button"
                        aria-label={`Add source column for ${field.path}`}
                        onClick={() =>
                          onUpdateRule(field.path, (prev) => {
                            const base =
                              prev.source_columns.length > 0 ? prev.source_columns : [''];
                            return {
                              ...prev,
                              source_columns: [...base, ''],
                            };
                          })
                        }
                        className="inline-flex h-6 items-center gap-0.5 rounded border px-1.5 text-[10px] font-medium cursor-pointer"
                        style={{
                          borderColor: 'var(--ms-border)',
                          color: 'var(--ms-fg-muted)',
                        }}
                        title="Concatenate another Source Column"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>Col</span>
                      </button>

                      {colSlots.length > 1 && (
                        <label className="inline-flex items-center gap-1 text-[10px]">
                          <span style={{ color: 'var(--ms-fg-muted)' }}>sep</span>
                          <input
                            type="text"
                            aria-label={`Separator for ${field.path}`}
                            value={rule.separator}
                            onChange={(e) =>
                              onUpdateRule(field.path, (prev) => ({
                                ...prev,
                                separator: e.target.value,
                              }))
                            }
                            className="ms-mono h-6 w-12 rounded border px-1.5 text-[11px]"
                            style={{
                              backgroundColor: 'var(--ms-ground)',
                              borderColor: 'var(--ms-border-strong)',
                              color: 'var(--ms-fg)',
                            }}
                          />
                        </label>
                      )}
                    </>
                  )}

                  {/* Compact Transform Pills */}
                  <label
                    className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-medium cursor-pointer select-none"
                    style={{
                      borderColor: rule.trim ? 'var(--ms-border-strong)' : 'var(--ms-border)',
                      backgroundColor: rule.trim ? 'var(--ms-surface-subtle)' : 'transparent',
                      color: 'var(--ms-fg)',
                    }}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Trim whitespace for ${field.path}`}
                      checked={rule.trim}
                      onChange={(e) =>
                        onUpdateRule(field.path, (prev) => ({
                          ...prev,
                          trim: e.target.checked,
                        }))
                      }
                    />
                    <span>trim</span>
                  </label>

                  <select
                    aria-label={`Casing for ${field.path}`}
                    value={rule.casing}
                    onChange={(e) =>
                      onUpdateRule(field.path, (prev) => ({
                        ...prev,
                        casing: e.target.value as CasingMode,
                      }))
                    }
                    className="h-6 rounded border px-1 text-[10px]"
                    style={{
                      backgroundColor: 'var(--ms-ground)',
                      borderColor: 'var(--ms-border-strong)',
                      color: 'var(--ms-fg)',
                    }}
                  >
                    <option value="none">case: none</option>
                    <option value="upper">UPPER</option>
                    <option value="lower">lower</option>
                  </select>

                  {field.type === 'date' && (
                    <input
                      type="text"
                      aria-label={`Date format for ${field.path}`}
                      value={rule.date_format ?? ''}
                      onChange={(e) =>
                        onUpdateRule(field.path, (prev) => ({
                          ...prev,
                          date_format: e.target.value || null,
                        }))
                      }
                      placeholder="YYYY-MM-DD"
                      className="ms-mono h-6 w-24 rounded border px-1.5 text-[11px]"
                      style={{
                        backgroundColor: 'var(--ms-ground)',
                        borderColor: 'var(--ms-border-strong)',
                        color: 'var(--ms-fg)',
                      }}
                      title="Date output format (defaults to ISO-8601 YYYY-MM-DD)"
                    />
                  )}

                  <input
                    type="text"
                    aria-label={`Default fallback for ${field.path}`}
                    value={rule.default_value === null ? '' : String(rule.default_value)}
                    onChange={(e) =>
                      onUpdateRule(field.path, (prev) => ({
                        ...prev,
                        default_value: e.target.value === '' ? null : e.target.value,
                      }))
                    }
                    placeholder="default..."
                    className="ms-mono h-6 w-24 rounded border px-1.5 text-[11px]"
                    style={{
                      backgroundColor: 'var(--ms-ground)',
                      borderColor: 'var(--ms-border)',
                      color: 'var(--ms-fg)',
                    }}
                  />
                </div>

                {/* Live Row 1 Coerced Value & Inline Error Pill */}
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
                      color: formattedSample.isNull
                        ? 'var(--ms-fg-muted)'
                        : 'var(--ms-success)',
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

                  {line.hasComma && (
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
        })}
      </div>
    </div>
  );
}
