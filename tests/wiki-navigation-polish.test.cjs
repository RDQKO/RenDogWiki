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

test('home search retains the village and the shared location viewer cycles through its photos', async () => {
  const { normalizeNpcPayload } = load('app/components/home/homeNpcDetails.ts');
  const npc = normalizeNpcPayload({
    id: 8, name: '라임', icon: '🔍', village_name: '슬라임 빌리지',
    pictures: ['https://example.org/first.webp', 'https://example.org/second.webp'],
  });
  const Npc = load('app/components/wiki/NpcDetailModal.tsx').default;
  await render(h(Npc, { npc, onClose() {} }));
  const modal = document.querySelector('.npc-detail-modal');
  assert.equal(modal.dataset.villageTheme, 'slime');
  assert.equal(modal.querySelector('.npc-modal-profile small').textContent, npc.village_name);
  const viewer = modal.querySelector('.npc-picture-slider');
  const count = () => viewer.querySelector('[aria-live]').textContent;
  assert.equal(count(), '1 / 2');
  await act(async () => Simulate.click(viewer.querySelector('[aria-label="이전 사진"]')));
  assert.equal(count(), '2 / 2');
  assert.equal(viewer.querySelector('img').alt, '라임 위치 2');
  await act(async () => Simulate.keyDown(viewer, {key:'ArrowRight'}));
  assert.equal(count(), '1 / 2');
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

test('desktop quest uses the village profile with location and reward chips, only narrow quests switch layouts', async t => {
  const viewport = Object.assign(new window.EventTarget(), {matches:false});
  t.mock.method(window, 'matchMedia', query => {
    assert.equal(query, '(max-width: 768px)');
    return viewport;
  });
  const Npc = load('app/components/wiki/NpcDetailModal.tsx').default;
  const npc = {
    id:7, name:'피글릿', icon:'🐷', village_name:'슬라임 빌리지',
    location_x:17, location_y:0, location_z:-51, line:'안내', quest:'목표',
    requirement:'선행 조건', rewards:[{icon:'💎', text:'강화석'}],
  };
  let closed = 0;
  const props = {npc, onClose:()=>{closed++;}};
  await render(h(Npc, props));
  const profile = () => document.querySelector('.npc-detail-modal-backdrop .npc-detail-modal');
  assert.equal(profile().dataset.villageTheme, 'slime');
  assert.match(profile().querySelector('.npc-modal-left').textContent, /피글릿/);
  assert.match(profile().querySelector('.npc-modal-right .mgr-chip').textContent, /강화석/);
  assert.deepEqual([...profile().querySelectorAll('[data-detail-field]')].map(el=>el.dataset.detailField),
    ['location','quest','reward','requirement','dialogue']);
  await act(async()=>{
    viewport.matches = true;
    viewport.dispatchEvent(new window.Event('change'));
  });
  assert.equal(profile(), null);
  assert.ok(document.querySelector('dialog.npc-detail-modal'));
  assert.ok(document.body.classList.contains('rd-modal-open'));
  await act(async()=>root.render(h(Npc, {...props,mode:'npc'})));
  assert.equal(profile().dataset.npcModalMode, 'npc');
  assert.equal(document.querySelector('dialog.npc-detail-modal'), null);
  assert.equal(profile().querySelector('[data-detail-field=quest]'), null);
  await act(async()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})));
  assert.equal(closed, 1);
});

test('mobile quest detail keeps dialogue, goal, rewards, coordinates and all location photos in reading order', async t => {
  t.mock.method(window, 'matchMedia', () => ({matches:true,addEventListener(){},removeEventListener(){}}));
  const Npc = load('app/components/wiki/NpcDetailModal.tsx').default;
  const npc = {
    id: 7, name: '라임', icon: '🔍', village_name: '슬라임 빌리지',
    line: '첫 줄\n둘째 줄', quest: '슬라임볼 30개', requirement: '선행 퀘스트',
    rewards: [{ icon: '💎', text: '강화석' }, { text: '두 번째 보상' }],
    location_x: 17, location_y: 0, location_z: -51,
    pictures: ['https://example.org/first.webp', 'https://example.org/second.webp'],
  };
  let closed = false;
  await render(h(Npc, {npc, onClose: () => {closed = true;}}));
  const quest = document.querySelector('dialog.npc-detail-modal');
  const fields = [...quest.querySelectorAll('[data-detail-field]')];
  assert.deepEqual(fields.map(el => el.dataset.detailField), ['dialogue','quest','requirement','reward','location']);
  assert.equal(fields[0].textContent, npc.line);
  assert.match(fields[1].textContent, /슬라임볼 30개/);
  assert.match(fields[2].textContent, /선행 퀘스트/);
  assert.deepEqual([...fields[3].querySelectorAll('li')].map(el => el.lastChild.textContent), ['강화석','두 번째 보상']);
  assert.match(fields[4].textContent, /X 17Y 0Z -51/);
  const photos = quest.querySelectorAll('button[aria-label^="위치 사진"]');
  assert.equal(photos.length, 2);

  // jsdom does not implement the native modal stack.
  const zoom = quest.querySelector('dialog');
  zoom.showModal = () => zoom.setAttribute('open', '');
  zoom.close = () => zoom.removeAttribute('open');
  await act(async () => Simulate.click(photos[1]));
  assert.equal(zoom.open, true);
  assert.match(zoom.querySelector('img').alt, /2$/);
  await act(async () => Simulate.keyDown(zoom, {key:'ArrowLeft'}));
  assert.match(zoom.querySelector('img').alt, /1$/);
  await act(async () => Simulate.click(zoom.querySelector('[aria-label="확대 사진 닫기"]')));
  assert.equal(zoom.open, false);
  assert.equal(closed, false);
  await act(async () => Simulate.click(quest.querySelector('[aria-label="퀘스트 상세 정보 닫기"]')));
  assert.equal(closed, true);
});
