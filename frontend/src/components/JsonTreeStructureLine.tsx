import type { TreeLine } from '../utils/jsonTree';
import { JsonTreeIndentGuides, JsonTreeLineGutter } from './JsonTreeLineGutter';

type StructureTreeLine = Exclude<TreeLine, { kind: 'leaf' }>;

interface JsonTreeStructureLineProps {
  line: StructureTreeLine;
  lineNumber: number;
}

export function JsonTreeStructureLine({ line, lineNumber }: JsonTreeStructureLineProps) {
  if (line.kind === 'open-root' || line.kind === 'close-root') {
    return (
      <div className="flex items-stretch min-h-8 text-xs">
        <JsonTreeLineGutter lineNumber={lineNumber} compact />
        <div
          className="ms-mono flex items-center px-3 py-1 font-semibold"
          style={{ color: 'var(--ms-fg-muted)' }}
        >
          {line.kind === 'open-root' ? '{' : '}'}
        </div>
      </div>
    );
  }

  if (line.kind === 'open-object') {
    return (
      <div className="flex items-stretch min-h-8 text-xs">
        <JsonTreeLineGutter lineNumber={lineNumber} compact />
        <div className="ms-mono flex items-stretch px-3">
          <JsonTreeIndentGuides depth={line.depth} />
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

  return (
    <div className="flex items-stretch min-h-8 text-xs">
      <JsonTreeLineGutter lineNumber={lineNumber} compact />
      <div className="ms-mono flex items-stretch px-3">
        <JsonTreeIndentGuides depth={line.depth} />
        <div className="flex items-center py-1 font-semibold" style={{ color: 'var(--ms-fg-muted)' }}>
          &#125;{line.hasComma ? ',' : ''}
        </div>
      </div>
    </div>
  );
}
