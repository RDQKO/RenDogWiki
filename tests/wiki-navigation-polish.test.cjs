const assert = require('node:assert/strict');
const { test, afterEach, after } = require('node:test');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://wiki.test/wiki?id=76', pretendToBeVisual: true });
for (const key of ['window','document','HTMLElement','Element','Node','Event','KeyboardEvent','MouseEvent','CustomEvent']) global[key] = dom.window[key];
global.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
Object.defineProperty(global,'navigator',{configurable:true,value:window.navigator});
global.IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = () => ({ matches:false, addEventListener(){}, removeEventListener(){} });
const React = require('react');
const { createRoot } = require('react-dom/client');
const { act, Simulate } = require('react-dom/test-utils');
const h = React.createElement;
const mod = value => ({ __esModule:true, default:value });
let root;
const globals = { window,document,HTMLElement,CustomEvent,navigator:window.navigator,getComputedStyle,fetch:(...args)=>fetchMock(...args) };
let fetchMock;
const load = makeLoader({
  '@/components/common/ManagedImage':mod(({src,...props})=>h('img',{src,...props})),
  './NpcPictureSlider':mod(()=>null),
  '@/components/auth/AuthProvider':{useAuth:()=>({canWrite:false,isAdmin:false})},
  '@/components/wiki/FaqUpsertModal':mod(()=>null),
  './FaqDetailModal':{FaqDetailModal:()=>null},
}, globals);
async function render(element) { const host=document.createElement('div');document.body.append(host);root=createRoot(host);await act(async()=>root.render(element)); }
afterEach(async()=>{if(root)await act(async()=>root.unmount());root=null;document.body.replaceChildren();});
after(()=>dom.window.close());

test('both detail dialogs use the existing village aliases; an NPC keeps its own village when opened elsewhere',async()=>{
  const {resolveVillageTheme}=load('app/wiki/lib/villageTheme.ts');
  for(const [name,theme] of [['슬라임 빌리지','slime'],['데저트 빌리지','desert'],['프로스트 타운','frost'],['언더 빌리지','under'],['셀로테레인','seloterain'],['아틀란티스','atlantis'],['크레토라','cretora'],['헬스토니아','hell'],['피날리스','finalis'],['알 수 없는 마을','default']])assert.equal(resolveVillageTheme(name),theme);
  const Npc=load('app/components/wiki/NpcDetailModal.tsx').default;
  await render(h(Npc,{npc:{id:1,name:'안내자',icon:'🐷',location_x:1,location_y:2,location_z:3,village_name:'헬스토니아'},villageName:'프로스트 타운',onClose(){}}));
  assert.equal(document.querySelector('.npc-detail-modal').dataset.villageTheme,'hell');
  const Head=load('app/components/wiki/HeadDetailModal.tsx').default;
  await act(async()=>root.render(h(Head,{head:{id:1,order:1,location_x:1,location_y:2,location_z:3},villageName:'헬스토니아',onClose(){}})));
  assert.equal(document.querySelector('.head-detail-modal').dataset.villageTheme,'hell');
});

test('FAQ shows nine questions per page, keeps the remaining pages reachable and resets paging after filtering',async()=>{
  const items=Array.from({length:19},(_,i)=>({id:i+1,title:`질문 ${i+1}`,content:'답변',tags:[],uploader:'Writer'}));
  fetchMock=async()=>Response.json({items});
  const Faq=load('app/components/wiki/FaqList.tsx').default;
  await render(h(Faq,{user:null}));
  const rows=()=>[...document.querySelectorAll('.faq-row:not(.muted)')];
  assert.equal(rows().length,9);assert.match(rows()[0].textContent,/질문 1$/);
  const page=n=>[...document.querySelectorAll('.faq-page')].find(el=>el.textContent===String(n));
  await act(async()=>Simulate.click(page(2)));assert.equal(rows().length,9);assert.match(rows()[0].textContent,/질문 10$/);
  await act(async()=>Simulate.click(page(3)));assert.equal(rows().length,1);assert.match(rows()[0].textContent,/질문 19$/);
  await act(async()=>Simulate.change(document.querySelector('input'),{target:{value:'질문 1'}}));
  assert.equal(rows().length,9);assert.equal(page(1).getAttribute('aria-current'),'page');
});
