import { Editor, Element, Node, Path, Transforms } from 'slate';
import { HistoryEditor } from 'slate-history';
import type { ComparisonItem, GuideComparison } from '@/types/slate';

export const MAX_COMPARISON_ITEMS = 12;
export const emptyItem = (): ComparisonItem => ({ label: '', value: '' });

export function newComparison(): GuideComparison {
  return { type: 'guide-comparison', columns: 4, items: Array.from({length: 4}, emptyItem), children: [{text: ''}] };
}

export function changeComparisonItems(editor: Editor, at: Path, items: ComparisonItem[]) {
  const node = Node.get(editor, at);
  if (!Element.isElement(node) || node.type !== 'guide-comparison' || !items.length) return;
  // Older documents may already exceed the limit. Keep them editable without truncating them.
  if (items.length > MAX_COMPARISON_ITEMS && items.length > node.items.length) return;
  const apply = () => Transforms.setNodes(editor, { items }, { at, voids: true });
  if (HistoryEditor.isHistoryEditor(editor)) HistoryEditor.withNewBatch(editor, apply);
  else apply();
}
