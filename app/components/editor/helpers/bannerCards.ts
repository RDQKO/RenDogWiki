import { Editor, Element, Node, Path, Range, Transforms } from 'slate';
import { HistoryEditor } from 'slate-history';
import type { BannerCardRowElement } from '@/types/slate';
import { normalizeBannerRow } from '@/components/wiki-render/banner/bannerCardModel';

const paragraph = () => ({ type: 'paragraph' as const, children: [{ text: '' }] });
function batch(editor: Editor, change: () => void) {
  const run = () => Editor.withoutNormalizing(editor, change);
  if (HistoryEditor.isHistoryEditor(editor)) HistoryEditor.withNewBatch(editor, run);
  else run();
}
export function insertBannerRow(editor: Editor, selection: Range | null, value: Partial<BannerCardRowElement>) {
  batch(editor, () => {
    if (selection && Node.has(editor, selection.anchor.path) && Node.has(editor, selection.focus.path)) Transforms.select(editor, selection);
    else Transforms.select(editor, Editor.end(editor, []));
    const entry = Editor.above(editor, { match: node => Element.isElement(node) && editor.isVoid(node) });
    if (entry) Transforms.insertNodes(editor, [normalizeBannerRow(value), paragraph()], { at: Path.next(entry[1]), select: true });
    else Transforms.insertNodes(editor, [normalizeBannerRow(value), paragraph()], { select: true });
  });
}
export function updateBannerRow(editor: Editor, at: Path, value: Partial<BannerCardRowElement>) {
  if (!Node.has(editor, at) || (Node.get(editor, at) as any).type !== 'banner-card-row') return false;
  const { cards, columns, accentColor } = normalizeBannerRow(value);
  batch(editor, () => Transforms.setNodes(editor, { cards, columns, accentColor }, { at }));
  return true;
}
export function manageBannerRow(editor: Editor, at: Path, action: 'duplicate' | 'paragraph' | 'delete' | 'swap') {
  if (!Node.has(editor, at) || (Node.get(editor, at) as any).type !== 'banner-card-row') return;
  const row = Node.get(editor, at) as BannerCardRowElement;
  if (action === 'swap' && (row.columns !== 2 || row.cards?.length !== 2)) return;
  batch(editor, () => {
    const after = Path.next(at);
    if (action === 'swap') Transforms.setNodes(editor, { cards: [row.cards[1], row.cards[0]] }, { at });
    else if (action === 'duplicate') {
      const copy = JSON.parse(JSON.stringify(Node.get(editor, at)));
      Transforms.insertNodes(editor, [copy, paragraph()], { at: after, select: true });
    } else if (action === 'paragraph') Transforms.insertNodes(editor, paragraph(), { at: after, select: true });
    else {
      Transforms.removeNodes(editor, { at });
      if (!editor.children.length) Transforms.insertNodes(editor, paragraph(), { at: [0], select: true });
    }
  });
}
