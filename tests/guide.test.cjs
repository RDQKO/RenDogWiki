const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createEditor, Editor, Node, Transforms } = require('slate');
const { withHistory } = require('slate-history');
const load = require('./helpers/load-ts.cjs').makeLoader();
const { withGuides, addGroup, selectedBlocks, pasteIntoInfoBox } = load('app/components/editor/helpers/guide.ts');
const { extractHeadings } = load('app/wiki/lib/extractHeadings.ts');
const p = text => ({type:'paragraph',children:[{text}]});
const setup = children => Object.assign(withGuides(withHistory(createEditor())),{children});
test('guide wraps only selected siblings and keeps order, marks and undo',()=>{
  const original = [p('a'),p('b'),{type:'info-box',boxType:'warning',children:[{text:'c',bold:true}]},p('d')];
  const e=setup(original);
  Transforms.select(e,{anchor:Editor.end(e,[2]),focus:Editor.start(e,[1])});
  assert.deepEqual(selectedBlocks(e),original.slice(1,3));
  addGroup(e,'guide-steps',e.selection);
  assert.deepEqual(e.children[1].children[0].children,original.slice(1,3));
  e.undo();
  assert.deepEqual(e.children,original);
});
test('paste preserves the info box when empty or fully selected',()=>{
  const e=setup([{type:'info-box',boxType:'info',children:[{text:''}]}]);
  for(const value of ['안내','줄1\n줄2']){
    Transforms.select(e,Editor.range(e,[0]));
    assert.equal(pasteIntoInfoBox(e,value),true);
    assert.equal(e.children[0].type,'info-box');
    assert.equal(Node.string(e.children[0]),value);
  }
});
test('nested tabs have distinct targets, collapsing and normalizing keeps panel content',()=>{
  const tab = child => ({type:'guide-tab',title:'지역',children:[child]});
  const tabs = (...children) => ({type:'guide-tabs',children});
  const e=setup([tabs(tab(tabs(tab(p('a')))),tab(p('b')))]);
  Editor.normalize(e,{force:true});
  assert.deepEqual(Array.from(extractHeadings(e.children),h=>h.domId),['rd-tab-0','rd-tab-1','rd-tab-2']);
  Transforms.select(e,Editor.end(e,[0,1]));
  addGroup(e,'guide-steps',e.selection);
  assert.equal(e.children[0].children[1].children[1].type,'guide-steps');
  assert.equal(Node.string(e),'ab');
});
