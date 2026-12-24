import { Editor, Element, Node, Path, Range, Transforms, type Descendant } from 'slate';
import { HistoryEditor } from 'slate-history';
import type { GuideGroup, GuidePanel, CustomElement } from '@/types/slate';

export const paragraph = (): CustomElement => ({type:'paragraph',children:[{text:''}]});
export function panel(type: GuideGroup['type'], n: number): GuidePanel {
  const tab = type === 'guide-tabs';
  return {type: tab ? 'guide-tab' : 'guide-step', title: (tab ? '탭 ' : '단계 ') + n, children:[paragraph()]};
}

function container(node: Node) {
  return Element.isElement(node) && ['collapsible','guide-tab','guide-step','table-cell'].includes(node.type);
}

// Work on siblings only. A partial selection in a complex block must not split a table or a card.
export function siblings(editor: Editor, range: Range) {
  const [start, end] = Range.edges(Editor.unhangRange(editor,range));
  let path = Path.common(start.path,end.path);
  while (path.length && !container(Node.get(editor,path))) path = Path.parent(path);
  const from = start.path[path.length], to = end.path[path.length];
  return {path, from, to, nodes: Node.ancestor(editor,path).children.slice(from,to+1)};
}

export function addGroup(editor:Editor, type:GuideGroup['type'], range:Range|null) {
  const selection = range && Node.has(editor,range.anchor.path) && Node.has(editor,range.focus.path) ? range : null;
  const section = panel(type,1);
  const group: GuideGroup = {type,children:[section]};
  let at: Path = [editor.children.length];
  const change = () => Editor.withoutNormalizing(editor, () => {
    if (selection) {
      const {path,from,to,nodes} = siblings(editor,selection);
      const selected = nodes as CustomElement[];
      const empty = selected.length === 1 && selected[0].type === 'paragraph' &&
        selected[0].children.every(x => 'text' in x && !x.text);
      if (!Range.isCollapsed(selection) || empty) {
        section.children = selected;
        at = [...path,from];
        for(let i=to;i>=from;i--) Transforms.removeNodes(editor,{at:[...path,i]});
      } else at = [...path,to+1];
    }
    Transforms.insertNodes(editor,group,{at});
    Transforms.select(editor,Editor.start(editor,at));
  });
  if (HistoryEditor.isHistoryEditor(editor)) HistoryEditor.withNewBatch(editor,change);
  else change();
}

export function withGuides(editor:Editor) {
  const normalize = editor.normalizeNode;
  editor.normalizeNode = entry => {
    const [node,path] = entry;
    if (Element.isElement(node)) {
      if (node.type === 'guide-step' || node.type === 'guide-tab') {
        if (!node.children.length) return Transforms.insertNodes(editor,paragraph(),{at:[...path,0]});
      }
      if (node.type === 'guide-tabs' || node.type === 'guide-steps') {
        if (!node.children.length) return Transforms.insertNodes(editor,panel(node.type,1),{at:[...path,0]});
        const expected = node.type === 'guide-tabs' ? 'guide-tab' : 'guide-step';
        const index = node.children.findIndex(child => child.type !== expected);
        if (index !== -1) {
          const at = [...path,index];
          const child = Node.get(editor,at);
          if (Element.isElement(child) && Editor.isBlock(editor,child)) {
            return Transforms.wrapNodes(editor,{...panel(node.type,index+1),children:[]},{at,match:(_,p)=>Path.equals(p,at)});
          }
          return Transforms.wrapNodes(editor,paragraph(),{at,match:(_,p)=>Path.equals(p,at)});
        }
      }
    }
    normalize(entry);
  };
  return editor;
}

export function pasteIntoInfoBox(editor:Editor, text:string) {
  const range = editor.selection;
  if (!range || !text) return false;
  const box = Editor.above(editor,{at:range.anchor,match:n=>Element.isElement(n)&&n.type==='info-box'});
  if (!box || !Path.isAncestor(box[1],range.focus.path)) return false;
  Transforms.insertText(editor,text.replace(/\r\n?/g,'\n'),{at:range});
  return true;
}

export function selectedBlocks(editor:Editor): Descendant[] {
  const range = editor.selection;
  if (!range || Range.isCollapsed(range)) return [];
  const {from,to,nodes} = siblings(editor,range);
  if (from===to) return [];
  return nodes as Descendant[];
}
