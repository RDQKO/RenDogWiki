const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');

const p = text => ({ type: 'paragraph', children: [{ text }] });
const item = (name, mode = 'epic') => ({ name, mode, prices: ['10','12','13','14','15','16'] });
const card = (...items) => ({ type: 'price-table-card', items, cardsPerRow: 3, children: [{ text: '' }] });

test('group old price rows inside tabs without crossing text, and undo edits without losing rows', () => {
  const load = makeLoader();
  const { createEditor, Editor, Transforms } = require('slate');
  const { withHistory } = require('slate-history');
  const { preparePriceEditorContent } = load('app/components/wiki-render/price-table/priceGroups.ts');
  const { changePriceTable, insertPriceTable, removePriceTable } = load('app/components/editor/helpers/priceTable.ts');
  const nested = [card(item('가')), p(''), card(item('나')), p('설명'), card(item('다'))];
  const editor = withHistory(createEditor());
  editor.isVoid = n => n.type === 'price-table-card';
  editor.children = preparePriceEditorContent([{type:'guide-tab',children:nested}, p('')]);
  const rows = () => editor.children[0].children;
  assert.equal(rows().length, 3);
  assert.equal(nested.length, 5);
  assert.equal(nested[0].items.length, 1);
  assert.equal(rows()[1].children[0].text, '설명');
  const names = () => Array.from(rows()[0].items, n => n.name).join(',');
  assert.equal(names(), '가,나');
  const edit = action => changePriceTable(editor, [0,0], action);
  edit({ type:'append',items:[item('라'),item('마')] });
  edit({ type:'image',index:2,image:'/icon' });
  edit({ type:'replace',index:2,item:item('새 이름') });
  edit({ type:'up',index:2 });
  assert.equal(names(),'가,새 이름,나,마');
  assert.equal(rows()[0].items[1].image,'/icon');
  edit({ type:'remove',index:1 });
  assert.equal(names(),'가,나,마');
  editor.undo();
  assert.equal(names(),'가,새 이름,나,마');
  removePriceTable(editor, [0,0]);
  assert.equal(rows().length, 2);
  editor.undo();
  assert.equal(names(),'가,새 이름,나,마');
  Transforms.select(editor,Editor.start(editor,[1]));
  insertPriceTable(editor,editor.selection,[item('자'),item('차')]);
  assert.equal(editor.children[1].items.length, 2);
  editor.undo();
  assert.equal(editor.children.length, 2);
});

test('editor reuses reader layouts, targets a filtered row, and adds multiple searched items in order', async () => {
  const { window } = new JSDOM('<div id="root"></div>', { pretendToBeVisual:true });
  for (const key of ['window','document','Document','ShadowRoot','HTMLElement','HTMLInputElement','HTMLTextAreaElement',
    'Range','Text','Element','Node','Event','MouseEvent','KeyboardEvent','CustomEvent','MutationObserver']) global[key]=window[key];
  Object.defineProperty(global, 'navigator', { configurable:true, value:window.navigator });
  for (const key of ['requestAnimationFrame','cancelAnimationFrame','getSelection','getComputedStyle']) global[key]=window[key].bind(window);
  global.IS_REACT_ACT_ENVIRONMENT=true;
  window.matchMedia = () => Object.assign(new window.EventTarget(), {matches:false});
  const { createElement:h } = require('react');
  const { act } = require('react-dom/test-utils');
  const root = require('react-dom/client').createRoot(document.querySelector('#root'));
  const { Slate, Editable, withReact } = require('slate-react');
  const { createEditor } = require('slate');
  const { withHistory } = require('slate-history');
  const db = [{...item('추가1'), id:1},{...item('추가2'), id:2}];
  const load = makeLoader({
    '@/components/wiki-render/GuideReader': { GuideIcon:()=>null },
    '@/components/common/SmartImage': () => null,
    '@/components/image/ImageSelectModal': () => null,
  }, { window, document, CustomEvent, getComputedStyle, fetch: async url => Response.json(
    url.includes('/suggest?') ? { items:db } : { item:db[Number(url.split('=')[1])-1] }
  )});
  const Adapter = load('app/components/editor/render/price-table/PriceTableEditorAdapter.tsx').default;
  const editor = withHistory(withReact(createEditor()));
  editor.isVoid = n => n.type==='price-table-card';
  const initial = [card(item('일반','block'), item('각성1'), item('각성2')), p('')];
  const renderElement = props => props.element.type === 'price-table-card'
    ? h(Adapter,props) : h('div',props.attributes,props.children);
  const query = selector => document.querySelector(selector);
  const click = label => act(async () => [...document.querySelectorAll('button')].find(b =>
    b.textContent === label || b.getAttribute('aria-label') === label).click());
  const input = (el,value) => act(async()=>{
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(el,value);
    el.dispatchEvent(new window.Event('input',{bubbles:true}));
  });
  try {
    await act(async()=>root.render(h(Slate,{editor,value:initial,onChange(){}},h(Editable,{renderElement}))));
    assert.equal(document.querySelectorAll('table[aria-label="아이템 시세"]').length,2);
    await click('두 줄 보기');
    assert.equal(document.querySelectorAll('[data-layout="split"] tr:first-child td small').length,6);
    await click('미리보기');
    assert.equal(query('button[title="행 편집"]'), null);
    await click('편집으로 돌아가기');
    await input(query('input[type=search]'),'각성2');
    await click('각성2 행 편집');
    await click('행 삭제');
    assert.equal(editor.children[0].items[1].name, '각성1');
    assert.equal(editor.children[0].items.length, 2);
    await act(async()=>editor.undo());
    assert.equal(editor.children[0].items[2].name, '각성2');
    await input(query('input[type=search]'),'');
    await click('아이템 추가');
    await input(query('[role=combobox]'),'추가');
    await act(async()=>new Promise(resolve=>setTimeout(resolve,215)));
    for(const i of [1,0]) await act(async()=>document.querySelectorAll('[role=option]')[i].click());
    await click('2개 추가');
    assert.equal(Array.from(editor.children[0].items, n=>n.name).join(','),'일반,각성1,각성2,추가2,추가1');
    assert.equal(query('[role=dialog]'),null);
  } finally {
    await act(async()=>root.unmount());
    window.close();
  }
});
