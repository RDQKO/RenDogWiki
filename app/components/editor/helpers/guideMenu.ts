import { Editor, Node, Path, Transforms } from 'slate';
import { HistoryEditor } from 'slate-history';
import type { GuideComparison, GuideGroup } from '@/types/slate';
import { panel, paragraph } from './guide';
import { changeComparisonItems, emptyItem, MAX_COMPARISON_ITEMS } from './comparison';

export type GuideTarget = {
  block: GuideGroup | GuideComparison;
  path: Path;
  index?: number;
};
export type GuideAction = 'add' | 'previous' | 'next' | 'remove' | 'search' | 'paragraph' | 'delete' | 'clear-icon';

// Resolve the clicked block, never the selection (which may be in an unrelated tab).
export function runGuideAction(editor: Editor, { block, path, index }: GuideTarget, action: GuideAction) {
  if (!Node.has(editor, path) || Node.get(editor, path) !== block) return;
  const comparison = block.type === 'guide-comparison';
  const count = comparison ? block.items.length : block.children.length;
  if (index != null && (index < 0 || index >= count)) return;
  const destination = index == null ? count : index + (action === 'previous' ? -1 : 1);
  if ((action === 'previous' || action === 'next') &&
      (destination < 0 || destination >= count)) return;

  if (comparison && action !== 'paragraph' && action !== 'delete') {
    const items = [...block.items];
    if (action === 'add' && count < MAX_COMPARISON_ITEMS) items.splice(destination, 0, emptyItem());
    else if (index != null && action === 'remove' && count > 1) items.splice(index, 1);
    else if (index != null && action === 'clear-icon') {
      const { label, value } = items[index];
      items[index] = { label, value };
    } else if (index != null && (action === 'previous' || action === 'next')) {
      [items[index], items[destination]] = [items[destination], items[index]];
    } else return;
    changeComparisonItems(editor, path, items);
    Transforms.select(editor, Editor.start(editor, path));
    return path;
  }

  let focus: Path | undefined;
  const apply = () => Editor.withoutNormalizing(editor, () => {
    if (action === 'paragraph') {
      focus = Path.next(path);
      Transforms.insertNodes(editor, paragraph(), { at: focus });
    } else if (action === 'delete' || (!comparison && action === 'remove' && count === 1 && index === 0)) {
      const parent = Path.parent(path);
      Transforms.removeNodes(editor, { at: path });
      if (!Node.ancestor(editor, parent).children.length) Transforms.insertNodes(editor, paragraph(), { at: path });
      focus = Node.has(editor, path) ? path : Path.previous(path);
    } else if (!comparison) {
      if (action === 'search' && block.type === 'guide-tabs') {
        Transforms.setNodes(editor, { searchable: !block.searchable }, { at: path });
      } else if (action === 'add') {
        focus = [...path, destination];
        Transforms.insertNodes(editor, panel(block.type, destination + 1), { at: focus });
      } else if (action === 'remove' && index != null) {
        Transforms.removeNodes(editor, { at: [...path, index] });
        focus = [...path, Math.min(index, count - 2)];
      } else if ((action === 'previous' || action === 'next') && index != null) {
        focus = [...path, destination];
        Transforms.moveNodes(editor, { at: [...path, index], to: focus });
      }
    }
    if (focus) Transforms.select(editor, Editor.start(editor, focus));
  });
  HistoryEditor.withNewBatch(editor, apply);
  return focus;
}
