import { Editor, Element, Node, Path, Transforms, Range } from 'slate';
import { HistoryEditor } from 'slate-history';
import type { PriceTableCardElement, PriceTableCardItem, PriceTableMode } from '@/types/slate';
import { isPriceBlock, isPriceSpacer } from '@/components/wiki-render/price-table/priceGroups';
import { normalizePickedPrices, type PickedPriceItem } from '@/components/wiki-render/price-table/priceTableLiveService';

export function priceItem(picked: PickedPriceItem): PriceTableCardItem {
  return { ...picked, mode: picked.mode as PriceTableMode, ...normalizePickedPrices(picked) };
}

function batch(editor: Editor, change: () => void) {
  const apply = () => Editor.withoutNormalizing(editor, change);
  if (HistoryEditor.isHistoryEditor(editor)) HistoryEditor.withNewBatch(editor, apply);
  else apply();
}

export function insertPriceTable(editor: Editor, selection: Range | null, items: PriceTableCardItem[]) {
  if (!items.length) return;
  batch(editor, () => {
    if (selection && Node.has(editor, selection.anchor.path) && Node.has(editor, selection.focus.path)) {
      Transforms.select(editor, selection);
    } else Transforms.select(editor, Editor.end(editor, []));
    const entry = Editor.above(editor, { match: node => Element.isElement(node) && editor.isVoid(node) });
    const blank = !entry && editor.selection && Range.isCollapsed(editor.selection) && Editor.above(editor, {
      match: node => Element.isElement(node) && isPriceSpacer(node),
    });
    const block: PriceTableCardElement = { type: 'price-table-card', items, cardsPerRow: 1, children: [{ text: '' }] };
    if (blank) {
      Transforms.insertNodes(editor, block, { at: blank[1] });
      Transforms.select(editor, Editor.start(editor, Path.next(blank[1])));
    } else {
      Transforms.insertNodes(editor, [block, { type: 'paragraph', children: [{ text: '' }] }], {
        ...(entry ? { at: Path.next(entry[1]) } : {}), select: true,
      });
    }
  });
}

type PriceEdit =
  | { type: 'append'; items: PriceTableCardItem[] }
  | { type: 'replace'; index: number; item: PriceTableCardItem }
  | { type: 'image'; index: number; image: string }
  | { type: 'up' | 'down' | 'remove'; index: number };

export function changePriceTable(editor: Editor, at: Path, action: PriceEdit) {
  if (!Editor.hasPath(editor, at)) return;
  const [block] = Editor.node(editor, at);
  if (!Element.isElement(block) || !isPriceBlock(block)) return;
  const items = block.items.slice();
  if (action.type === 'append') {
    if (!action.items.length) return;
    items.push(...action.items);
  } else {
    const { index } = action;
    if (!items[index]) return;
    switch (action.type) {
      case 'replace':
        items[index] = { ...items[index], ...action.item };
        break;
      case 'image':
        items[index] = { ...items[index], image: action.image };
        break;
      case 'remove':
        if (items.length === 1) return;
        items.splice(index, 1);
        break;
      default: {
        const next = index + (action.type === 'up' ? -1 : 1);
        if (!items[next]) return;
        [items[index], items[next]] = [items[next], items[index]];
      }
    }
  }
  batch(editor, () => Transforms.setNodes(editor, { items }, { at, voids: true }));
}

export function removePriceTable(editor: Editor, at: Path) {
  if (!Editor.hasPath(editor, at)) return;
  const [block] = Editor.node(editor, at);
  if (!Element.isElement(block) || !isPriceBlock(block)) return;
  batch(editor, () => {
    Transforms.removeNodes(editor, { at });
    if (!Node.ancestor(editor, Path.parent(at)).children.length) {
      Transforms.insertNodes(editor, { type: 'paragraph', children: [{ text: '' }] }, { at });
    }
    Transforms.select(editor, Editor.start(editor, Node.has(editor, at) ? at : Path.previous(at)));
  });
}
