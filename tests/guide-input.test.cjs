const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');

test('guide fields keep Korean IME drafts local and commit to the correct Slate node', async () => {
  const { window } = new JSDOM('<div id="root"></div>', { pretendToBeVisual:true });
  for (const key of ['window','document','Document','ShadowRoot','HTMLElement','HTMLInputElement','HTMLTextAreaElement',
    'Range','Text','Element','Node','Event','MouseEvent','KeyboardEvent','CustomEvent','MutationObserver']) global[key]=window[key];
  Object.defineProperty(global, 'navigator', { configurable:true, value:window.navigator });
  for (const key of ['requestAnimationFrame','cancelAnimationFrame','getSelection','getComputedStyle']) global[key]=window[key].bind(window);
  global.IS_REACT_ACT_ENVIRONMENT=true;
  const { createElement:h } = require('react');
  const { act } = require('react-dom/test-utils');
  const root = require('react-dom/client').createRoot(document.querySelector('#root'));
  const { Slate, Editable, withReact } = require('slate-react');
  const { createEditor, Node:SlateNode } = require('slate');
  const { withHistory } = require('slate-history');
  const load = makeLoader({
    '@/components/wiki-render/GuideReader': { GuideBody:({children})=>children, GuideIcon:()=>null },
    '@/components/wiki-render/GuideExtras': { Comparison:()=>null },
    './HeadingIconSelectModal':()=>null,
  }, { window, document });
  const { GuideEditor } = load('app/components/editor/GuideEditor.tsx');
  const { ComparisonEditor } = load('app/components/editor/ComparisonEditor.tsx');
  const editor = withHistory(withReact(createEditor()));
  editor.isVoid = n => n.type==='image' || n.type==='guide-comparison';
  const initial = [
    {type:'paragraph',children:[{text:'본문'}]},
    {type:'guide-steps',children:[{type:'guide-step',title:'시작',children:[
      {type:'image',url:'/sample',children:[{text:''}]},
      {type:'guide-comparison',columns:2,items:[{label:'',value:''}],children:[{text:''}]},
    ]}]},
  ];
  const renderElement = props => props.element.type.startsWith('guide-')
    ? h(props.element.type==='guide-comparison' ? ComparisonEditor : GuideEditor,{...props,editor})
    : h('div',props.attributes,props.children);
  const compose = (el,type,data='') => act(async()=>el.dispatchEvent(new window.CompositionEvent(type,{bubbles:true,data})));
  const input = (el,value,isComposing=true) => act(async()=>{
    const setValue = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set;
    setValue.call(el,value);
    el.dispatchEvent(new window.InputEvent('input',{bubbles:true,isComposing}));
  });
  try {
    await act(async()=>root.render(h(Slate,{editor,value:initial,onChange(){}},h(Editable,{renderElement}))));
    const step = () => editor.children[1].children[0];
    const photo = document.querySelector('input[placeholder="선택 사항"]');
    await act(async()=>photo.focus());
    await compose(photo,'compositionstart');
    for(const v of ['ㄱ','고','과','광']) await input(photo,v);
    assert.equal(step().children[0].caption, undefined);
    await compose(photo,'compositionend','광');
    assert.equal(step().children[0].caption,'광');
    assert.equal(document.activeElement, photo);
    await compose(photo,'compositionstart');
    for(const v of ['광ㅅ','광사','광산']) await input(photo,v);
    await act(async()=>photo.blur());
    assert.equal(step().children[0].caption,'광산');
    assert.equal(editor.history.undos.length,2);
    await act(async()=>editor.undo());
    assert.equal(photo.value,'광');
    const row = document.querySelector('[aria-label="항목 1"]');
    await act(async()=>row.focus());
    await compose(row,'compositionstart');
    await input(row,'ㄱ');
    await input(row,'광');
    assert.equal(step().children[1].items[0].label,'');
    await compose(row,'compositionend','광');
    await input(row,'광물 1',false);
    assert.equal(step().children[1].items[0].label,'광물 1');
    const detail = document.querySelector('textarea[aria-label="내용 1"]');
    await act(async()=>detail.focus());
    await input(detail,'일반 광석\n입장권 1개',false);
    assert.equal(step().children[1].items[0].value,'일반 광석\n입장권 1개');
    await act(async()=>editor.undo());
    assert.equal(detail.value,'');
    assert.equal(SlateNode.string(editor),'본문');
  } finally {
    await act(async()=>root.unmount());
    window.close();
  }
});
