export function getNestedValue(record: Record<string, unknown>, path: string): unknown {
  const segments = path.split('.');
  let current: unknown = record;
  for (const segment of segments) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

export function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function slugifyFilename(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'wrangler-export';
}

export interface JsonToken {
  type: 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punct';
  text: string;
  offset: number;
}

const JSON_TOKEN_RE =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

export function tokenizeJson(jsonText: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let lastIndex = 0;

  for (const match of jsonText.matchAll(JSON_TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ type: 'punct', text: jsonText.slice(lastIndex, idx), offset: lastIndex });
    }
    const raw = match[0];
    if (raw.startsWith('"')) {
      if (raw.endsWith(':')) {
        tokens.push({ type: 'key', text: raw.slice(0, -1), offset: idx });
        tokens.push({ type: 'punct', text: ':', offset: idx + raw.length - 1 });
      } else {
        tokens.push({ type: 'string', text: raw, offset: idx });
      }
    } else if (raw === 'true' || raw === 'false') {
      tokens.push({ type: 'boolean', text: raw, offset: idx });
    } else if (raw === 'null') {
      tokens.push({ type: 'null', text: raw, offset: idx });
    } else {
      tokens.push({ type: 'number', text: raw, offset: idx });
    }
    lastIndex = idx + raw.length;
  }

  if (lastIndex < jsonText.length) {
    tokens.push({ type: 'punct', text: jsonText.slice(lastIndex), offset: lastIndex });
  }
  return tokens;
}

export function tokenColor(type: JsonToken['type']): string {
  switch (type) {
    case 'key':
      return 'var(--ms-primary)';
    case 'string':
      return 'var(--ms-success)';
    case 'number':
      return 'var(--ms-warning)';
    case 'boolean':
      return 'var(--ms-primary)';
    case 'null':
      return 'var(--ms-fg-muted)';
    default:
      return 'var(--ms-fg)';
  }
}
