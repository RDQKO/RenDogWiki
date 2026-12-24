const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createEditor, Editor, Node, Transforms } = require('slate');
const { withHistory } = require('slate-history');
const load = require('./helpers/load-ts.cjs').makeLoader();
const { withGuides, panel, paragraph } = load('app/components/editor/helpers/guide.ts');
const { newComparison } = load('app/components/editor/helpers/comparison.ts');
const { runGuideAction } = load('app/components/editor/helpers/guideMenu.ts');
const group = type => ({ type, children: [panel(type, 1), panel(type, 2)] });
const setup = block => {
  const editor = withGuides(withHistory(createEditor()));
  editor.isVoid = node => node.type === 'guide-comparison';
  editor.children = [block, paragraph()];
  Transforms.select(editor, Editor.start(editor, [1]));
  return editor;
};
function act(editor, action, index, path = [0]) {
  return runGuideAction(editor, { path, index, block: Node.get(editor, path) }, action);
}

test('context actions work on the clicked panel, not the selection, and undo individually', () => {
  for (const type of ['guide-tabs', 'guide-steps']) {
    const block = group(type);
    const editor = setup(block);
    const second = block.children[1];
    act(editor, 'previous', 1);
    assert.equal(editor.children[0].children[0].title, second.title);
    act(editor, 'add', 0);
    assert.equal(editor.children[0].children.length, 3);
    editor.undo();
    assert.equal(editor.children[0].children.length, 2);
    editor.undo();
    assert.equal(editor.children[0].children[1].title, second.title);
    act(editor, 'remove', 0);
    act(editor, 'remove', 0);
    assert.equal(editor.children[0].type, 'paragraph');
    editor.undo();
    assert.equal(editor.children[0].children.length, 1);
  }
});

test('nested comparisons keep their parent, item order, additions cap, and undo', () => {
  const block = group('guide-tabs');
  const comparison = newComparison();
  comparison.items[0] = { label: 'A', value: 'B', icon: '🌱' };
  block.children[0].children = [comparison];
  const editor = setup(block);
  const path = [0,0,0];
  const items = () => Node.get(editor,path).items;
  act(editor, 'next', 0, path);
  assert.equal(items()[1].label, 'A');
  act(editor, 'remove', 1, path);
  assert.equal(items().length, 3);
  editor.undo();
  assert.equal(items()[1].icon, '🌱');
  for (let i = 0; i < 10; i++) act(editor, 'add', 0, path);
  assert.equal(items().length, 12);
  act(editor, 'paragraph', undefined, path);
  assert.equal(Node.get(editor, [0,0,1]).type,'paragraph');
  editor.undo();
  act(editor, 'delete', undefined, path);
  assert.equal(Node.get(editor, path).type,'paragraph');
  editor.undo();
  assert.equal(items().length, 12);
});

test('removed or replaced targets are never acted on twice', () => {
  const block = group('guide-tabs');
  const editor = setup(block);
  act(editor, 'search');
  runGuideAction(editor, {block, path:[0]}, 'delete');
  assert.equal(editor.children[0].searchable,true);
});

test('comparison toolbar uses four editable defaults and one undo batch per deletion', () => {
  const { changeComparisonItems, emptyItem } = load('app/components/editor/helpers/comparison.ts');
  const block = newComparison();
  assert.equal(block.items.length,4);
  assert.notEqual(block.items[0],block.items[1]);
  const e = setup(block);
  const saved = block.items.map((item,i)=>({...item,label:'항목 '+i,value:'설명 '+i,icon:'🌿'}));
  changeComparisonItems(e,[0],saved);
  changeComparisonItems(e,[0],saved.filter((_,i)=>i!==1));
  e.undo();
  assert.deepEqual(e.children[0].items,saved);
  e.redo();
  assert.deepEqual(e.children[0].items,saved.filter((_,i)=>i!==1));
  changeComparisonItems(e,[0],[]);
  assert.equal(e.children[0].items.length,3);
  changeComparisonItems(e,[0],Array.from({length:13},emptyItem));
  assert.equal(e.children[0].items.length,3);
  const old = newComparison();
  old.items = Array.from({length:14},emptyItem);
  const legacy = setup(old);
  changeComparisonItems(legacy,[0],old.items.slice(1));
  assert.equal(legacy.children[0].items.length,13);
  legacy.undo();
  assert.equal(legacy.children[0].items.length,14);
});
