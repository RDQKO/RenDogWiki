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

const { searchGuides } = load('app/components/wiki-render/guideSearch.ts');
const tab = (title,children) => ({ type:'guide-tab',title,children });
const row = (...texts) => ({type:'table-row',children:texts.map(text => ({type:'table-cell',children:[p(text)]}))});
const grid = (...rows) => ({type:'table',children:[row('등록 아이템','보상'),...rows]});

test('tab search joins only matching data rows under one header and retains their rich cells and source locations', () => {
  const first=row('가디언','강화석');
  first.children[0].children[0].children.push({type:'inline-image',url:'/item.png',children:[{text:''}]});
  const last=row('도감','가 디 언');
  const panels=[tab('1쪽',[grid(first,row('검','보석'))]),tab('2쪽',[grid(last)])];
  const result=searchGuides(panels,' 가디언 ');
  assert.equal(result.count,2);
  assert.equal(result.tables.length,1);
  assert.equal(result.tables[0].rows[0].row, first);
  assert.equal(result.tables[0].rows[1].row, last);
  assert.equal(result.tables[0].rows[1].panel,1);
  assert.equal(Node.string(result.tables[0].header),'등록 아이템보상');
  assert.equal(panels[0].children[0].children.length,3);
  assert.equal(searchGuides(panels,'없는 단어').count,0);
  assert.equal(searchGuides(panels,'  ').count,0);
});

test('tab search shows matching price items, full prose and context for merged rows',()=>{
  const item={name:'가디언',mode:'epic',prices:['51']};
  const merged=grid(row('가디언','무기'),row('기타','무기'));
  merged.children[1].children[0].rowspan=2;
  const panels=[tab('가격',[{type:'price-table-card',items:[item,{name:'기타'}],children:[{text:''}]}]),
    tab('설명',[p('가디언은 무기입니다.'),p('설명 2')]),tab('표',[merged])];
  const result=searchGuides(panels,'가디언');
  assert.equal(result.count,3);
  assert.equal(result.prices[0][1][0],item);
  assert.deepEqual([...result.whole],[1,2]);
  assert.equal(result.tables.length,0);
});

test('reader keeps focus, replaces the active table with results and jumps to the source tab', async () => {
  const { JSDOM }=require('jsdom');
  const dom=new JSDOM('<div id="mount"></div>',{pretendToBeVisual:true});
  const {window}=dom;
  const {document}=window;
  const names=['window','document','HTMLElement','IS_REACT_ACT_ENVIRONMENT'];
  const previous=names.map(key=>[key,Object.getOwnPropertyDescriptor(global,key)]);
  Object.assign(global,{window,document,HTMLElement:window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const h=require('react').createElement;
  const {act}=require('react-dom/test-utils');
  const root=require('react-dom/client').createRoot(document.getElementById('mount'));
  try {
    const loadView=require('./helpers/load-ts.cjs').makeLoader({
      '@/components/common/ManagedImage':()=>null,
      '@/wiki/lib/read/PriceTableReadAdapter':()=>null,
      '@lib/cdn': {cdn:v=>v}
    },{window,document,HTMLElement:window.HTMLElement,Event:window.Event,requestAnimationFrame:fn=>fn()});
    window.HTMLElement.prototype.scrollIntoView=()=>{};
    const Guide=loadView('app/components/wiki-render/GuideReader.tsx').default;
    const group={type:'guide-tabs',numbered:true,searchable:true,children:[
      tab('1쪽',[grid(row('대검','주화'))]),tab('2쪽',[grid(row('모자','보석'))])
    ]};
    await act(async()=>root.render(h(Guide,{group,renderCell:(cell,i)=>h('td',{key:i},Node.string(cell))},'대검','모자')));
    const input=document.querySelector('input');
    input.focus();
    await act(async()=>{
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'보석');
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
    });
    assert.equal(document.activeElement,input);
    assert.equal(document.querySelectorAll('tr').length,2);
    assert.equal(document.querySelector('tr:last-child').textContent,'2쪽모자보석');
    assert.equal(document.querySelectorAll('[role=tabpanel]:not([hidden])').length,0);
    await act(async()=>document.querySelector('.rd-source').click());
    assert.equal(input.value,'');
    assert.equal(document.querySelector('[aria-selected=true]').textContent,'2');
    const all=document.querySelector('.rd-expand');
    assert.equal(all.nextElementSibling.getAttribute('role'),'tablist');
    assert.equal(all.getAttribute('aria-pressed'),'false');
    await act(async()=>all.click());
    assert.equal(all.getAttribute('aria-pressed'),'true');
    assert.equal(document.querySelectorAll('[role=tabpanel]:not([hidden])').length,2);
    await act(async()=>all.click());
    assert.equal(document.querySelector('[aria-selected=true]').textContent,'2');
    assert.equal(document.querySelectorAll('[role=tabpanel]:not([hidden])').length,1);
  } finally {
    await act(async()=>root.unmount());
    dom.window.close();
    for(const [key,descriptor] of previous){
      if(descriptor)Object.defineProperty(global,key,descriptor);
      else delete global[key];
    }
  }
});
