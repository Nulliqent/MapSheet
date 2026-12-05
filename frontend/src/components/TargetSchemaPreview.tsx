import type { TargetField } from '../types/domain';
import { buildTreeNodes, flattenTreeToLines, getTreeLineKey, type TreeLine } from '../utils/jsonTree';
import { isInvalidFieldPath } from '../utils/schemaIo';

interface TargetSchemaPreviewProps {
  name: string;
  fields: TargetField[];
}

const INDENT_PX = 18;

function LineGutter({ lineNumber }: { lineNumber: number }) {
  return (
    <span
      className="w-10 shrink-0 select-none border-r pr-2 text-right text-[11px]"
      style={{ borderColor: 'var(--ms-border)', color: 'var(--ms-fg-muted)' }}
      aria-hidden="true"
    >
      {lineNumber}
    </span>
  );
}

function StructureText({ line }: { line: Exclude<TreeLine, { kind: 'leaf' }> }) {
  if (line.kind === 'open-object') {
    return (
      <>
        <span className="font-semibold" style={{ color: 'var(--ms-primary)' }}>&quot;{line.key}&quot;</span>
        <span style={{ color: 'var(--ms-fg-muted)' }}>: {'{'}</span>
      </>
    );
  }
  const text =
    line.kind === 'open-root' ? '{' : line.kind === 'close-root' ? '}' : `}${line.hasComma ? ',' : ''}`;
  return <span style={{ color: 'var(--ms-fg-muted)' }}>{text}</span>;
}

function LeafText({ line }: { line: Extract<TreeLine, { kind: 'leaf' }> }) {
  const { field } = line;
  const hasDefault = field.default !== null && field.default !== '';
  return (
    <>
      <span className="font-semibold" style={{ color: 'var(--ms-primary)' }}>&quot;{line.key}&quot;</span>
      <span style={{ color: 'var(--ms-fg-muted)' }}>:</span>
      <span
        className="rounded px-1.5 py-0.5 text-[10px] font-medium"
        style={{ backgroundColor: 'var(--ms-surface-subtle)', color: 'var(--ms-fg-muted)' }}
      >
        {field.type}
      </span>
      {field.required && (
        <span className="text-[10px] font-semibold" style={{ color: 'var(--ms-danger)' }}>
          REQ
        </span>
      )}
      <span className="ml-auto pr-1" style={{ color: 'var(--ms-fg-muted)' }}>
        {hasDefault ? (
          <>
            default <span style={{ color: 'var(--ms-fg)' }}>{JSON.stringify(field.default)}</span>
          </>
        ) : (
          <span className="italic">null if unmapped</span>
        )}
        {line.hasComma ? ',' : ''}
      </span>
    </>
  );
}

/** Read-only, line-numbered JSON-Tree of the Output Record a Target Schema produces. */
export function TargetSchemaPreview({ name, fields }: TargetSchemaPreviewProps) {
  const validFields = fields
    .filter((f) => !isInvalidFieldPath(f.path))
    .map((f) => ({ ...f, path: f.path.trim() }));
  const skippedCount = fields.length - validFields.length;
  const lines = flattenTreeToLines(buildTreeNodes(validFields));
  const fieldLabel = validFields.length === 1 ? 'field' : 'fields';

  return (
    <section
      aria-label="Output Record preview"
      className="rounded-md border overflow-hidden"
      style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
    >
      <div
        className="flex items-center justify-between border-b px-4 py-2 text-[11px] font-semibold uppercase tracking-wider"
        style={{
          backgroundColor: 'var(--ms-surface-subtle)',
          borderColor: 'var(--ms-border)',
          color: 'var(--ms-fg-muted)',
        }}
      >
        <span>
          {name.trim() || 'Untitled schema'} · Output Record ({validFields.length} {fieldLabel})
        </span>
        {skippedCount > 0 && (
          <span className="normal-case font-medium tracking-normal" style={{ color: 'var(--ms-warning)' }}>
            {skippedCount} {skippedCount === 1 ? 'row' : 'rows'} without a valid path
          </span>
        )}
      </div>

      {validFields.length === 0 ? (
        <p className="px-4 py-6 text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
          No fields yet. Switch to Fields and add a target path.
        </p>
      ) : (
        <div className="ms-mono text-xs">
          {lines.map((line, idx) => (
            <div
              key={getTreeLineKey(line)}
              className="flex min-h-8 items-center transition-colors duration-150 hover:bg-[var(--ms-primary-soft)]"
            >
              <LineGutter lineNumber={idx + 1} />
              <span
                className="flex flex-1 items-center gap-1.5 px-3"
                style={{ paddingLeft: `calc(0.75rem + ${line.depth * INDENT_PX}px)` }}
              >
                {line.kind === 'leaf' ? <LeafText line={line} /> : <StructureText line={line} />}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
