import type { Descendant } from 'slate';
import type { PriceTableCardElement } from '@/types/slate';
import type { PriceTablePreparedItem } from './types';

export function isPriceBlock(node: Descendant): node is PriceTableCardElement {
  return 'type' in node && node.type === 'price-table-card' && Array.isArray(node.items);
}

export function isPriceSpacer(node: Descendant) {
  return 'type' in node && node.type === 'paragraph' && node.children.every(
    child => 'text' in child && !child.text.replace(/\u200b/g, '').trim(),
  );
}

// Old card rows were split every 2–5 items. Never merge through text, an
// inline image, a section boundary or another component, or mutate Slate.
export function mergePriceRows(nodes: Descendant[]): Descendant[] {
  if (!nodes.some(isPriceBlock)) return nodes;
  const result: Descendant[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!isPriceBlock(node)) {
      result.push(node);
      continue;
    }
    const items = node.items.slice();
    let next = i + 1;
    while (next < nodes.length) {
      const other = nodes[next];
      if (isPriceBlock(other)) {
        items.push(...other.items);
        i = next;
      } else if (!isPriceSpacer(other)) break;
      next++;
    }
    result.push({ ...node, items });
  }
  return result;
}

// Normalize only at an editor load boundary. Running this on every change
// would invalidate Slate paths, the current selection and undo history.
export function preparePriceEditorContent(nodes: Descendant[]): Descendant[] {
  let changed = false;
  const nested = nodes.map(node => {
    if (!('children' in node) || isPriceBlock(node)) return node;
    const children = preparePriceEditorContent(node.children);
    if (children === node.children) return node;
    changed = true;
    return { ...node, children } as Descendant;
  });
  const merged = mergePriceRows(changed ? nested : nodes);
  return changed || merged.length !== nodes.length ? merged : nodes;
}

export function matchPriceName(value: string, query: string) {
  const fold = (s: string) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase();
  return fold(value).includes(fold(query));
}

export function splitPriceColumns(items: PriceTablePreparedItem[]) {
  const groups: { stages: string[]; items: PriceTablePreparedItem[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && item.stages.length === last.stages.length &&
        item.stages.every((name, i) => last.stages[i] === name)) {
      last.items.push(item);
    } else {
      groups.push({ stages: item.stages, items: [item] });
    }
  }
  return groups;
}
