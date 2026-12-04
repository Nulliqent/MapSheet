import type { TargetField } from '../types/domain';

export type TreeNode =
  | { kind: 'object'; key: string; fullPath: string; children: TreeNode[] }
  | { kind: 'leaf'; key: string; field: TargetField };

export type TreeLine =
  | { kind: 'open-root'; depth: number }
  | { kind: 'close-root'; depth: number }
  | { kind: 'open-object'; depth: number; key: string; fullPath: string }
  | { kind: 'close-object'; depth: number; fullPath: string; hasComma: boolean }
  | { kind: 'leaf'; depth: number; key: string; field: TargetField; hasComma: boolean };

function ensureObjectBranch(
  children: TreeNode[],
  key: string,
  fullPath: string,
): Extract<TreeNode, { kind: 'object' }> {
  const existing = children.find(
    (n): n is Extract<TreeNode, { kind: 'object' }> => n.kind === 'object' && n.key === key,
  );
  if (existing) {
    return existing;
  }
  const created: Extract<TreeNode, { kind: 'object' }> = {
    kind: 'object',
    key,
    fullPath,
    children: [],
  };
  children.push(created);
  return created;
}

export function buildTreeNodes(fields: TargetField[]): TreeNode[] {
  const root: TreeNode[] = [];

  for (const field of fields) {
    const segments = field.path.split('.').filter(Boolean);
    if (segments.length === 0) continue;

    let currentChildren = root;
    let prefix = '';

    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      const fullPath = prefix ? `${prefix}.${seg}` : seg;
      if (i === segments.length - 1) {
        currentChildren.push({ kind: 'leaf', key: seg, field });
      } else {
        const branch = ensureObjectBranch(currentChildren, seg, fullPath);
        currentChildren = branch.children;
        prefix = fullPath;
      }
    }
  }

  return root;
}

function walkTreeNodes(list: TreeNode[], depth: number, lines: TreeLine[]): void {
  list.forEach((node, index) => {
    const hasComma = index < list.length - 1;
    if (node.kind === 'object') {
      lines.push({
        kind: 'open-object',
        depth,
        key: node.key,
        fullPath: node.fullPath,
      });
      walkTreeNodes(node.children, depth + 1, lines);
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
}

export function flattenTreeToLines(nodes: TreeNode[]): TreeLine[] {
  const lines: TreeLine[] = [{ kind: 'open-root', depth: 0 }];
  walkTreeNodes(nodes, 1, lines);
  lines.push({ kind: 'close-root', depth: 0 });
  return lines;
}

export function formatJsonSample(value: unknown): { text: string; isNull: boolean } {
  if (value === null || value === undefined) {
    return { text: 'null', isNull: true };
  }
  if (typeof value === 'boolean' || typeof value === 'number') {
    return { text: String(value), isNull: false };
  }
  try {
    return { text: JSON.stringify(value) ?? '[unserializable]', isNull: false };
  } catch {
    return { text: '[unserializable]', isNull: false };
  }
}

export function getTreeLineKey(line: TreeLine): string {
  switch (line.kind) {
    case 'open-root':
    case 'close-root':
      return line.kind;
    case 'open-object':
      return `open-${line.fullPath}`;
    case 'close-object':
      return `close-${line.fullPath}`;
    case 'leaf':
      return `leaf-${line.field.path}`;
  }
}
