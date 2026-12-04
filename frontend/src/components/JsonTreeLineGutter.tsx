interface JsonTreeLineGutterProps {
  lineNumber: number;
  compact?: boolean;
}

export function JsonTreeLineGutter({ lineNumber, compact = false }: JsonTreeLineGutterProps) {
  return (
    <span
      data-testid="json-tree-line-number"
      className={`ms-mono w-11 shrink-0 select-none border-r px-2.5 ${compact ? 'py-1.5' : 'py-2'} text-right text-[11px]`}
      style={{
        backgroundColor: 'var(--ms-surface-subtle)',
        borderColor: 'var(--ms-border)',
        color: 'var(--ms-fg-muted)',
      }}
    >
      {lineNumber}
    </span>
  );
}

export function JsonTreeIndentGuides({ depth }: { depth: number }) {
  if (depth <= 0) return null;
  const levels = Array.from({ length: depth }, (_, i) => i + 1);
  return (
    <span className="inline-flex self-stretch shrink-0" aria-hidden="true">
      {levels.map((level) => (
        <span
          key={`indent-level-${level}`}
          className="inline-block w-5 self-stretch border-l"
          style={{ borderColor: 'var(--ms-border)' }}
        />
      ))}
    </span>
  );
}
