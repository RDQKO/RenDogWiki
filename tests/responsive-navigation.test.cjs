const assert = require('node:assert/strict');
const { test, afterEach, after } = require('node:test');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true, url: 'https://wiki.test/wiki?id=76' });
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'KeyboardEvent', 'MouseEvent']) global[key] = dom.window[key];
global.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
Object.defineProperty(global, 'navigator', { configurable: true, value: window.navigator });
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { createRoot } = require('react-dom/client');
const { act, Simulate } = require('react-dom/test-utils');
const h = React.createElement;
let width = 1024;
let reducedMotion = false;
const queries = new Map();
window.matchMedia = query => {
  if (!queries.has(query)) {
    const listeners = new Set();
    const media = { get matches() { if (query.includes('prefers-reduced-motion')) return reducedMotion; const match = query.match(/(min|max)-width: (\d+)px/); return match ? (match[1] === 'min' ? width >= +match[2] : width <= +match[2]) : false; }, addEventListener(_, fn) { listeners.add(fn); }, removeEventListener(_, fn) { listeners.delete(fn); }, emit() { for (const fn of [...listeners]) fn(); } };
    queries.set(query, media);
  }
  return queries.get(query);
};
const load = makeLoader({ './TableOfContents': { __esModule: true, default: ({ onNavigate }) => h('button', { onClick: onNavigate }, '장비 안내로 이동') } }, { window, document, HTMLElement, getComputedStyle });
const Drawer = load('app/components/wiki/WikiCategoryDrawer.tsx').default;
const Nav = load('app/components/wiki/MobileWikiNav.tsx').default;
let root;
async function render(element) { const host = document.createElement('div'); document.body.append(host); root = createRoot(host); await act(async () => root.render(element)); }
const button = label => [...document.querySelectorAll('button')].find(el => (el.getAttribute('aria-label') || el.textContent) === label);
async function click(label) { await act(async () => Simulate.click(button(label))); }
async function resize(value) { await act(async () => { width = value; for (const media of queries.values()) media.emit(); }); }
afterEach(async () => { if (root) await act(async () => root.unmount()); root = null; reducedMotion = false; document.body.replaceChildren(); document.body.style.overflow = ''; queries.clear(); });
after(() => dom.window.close());

test('compact category drawer is absent while closed, traps focus, collapses categories and restores the trigger on Escape', async () => {
  width = 1024; let collapsed = 0;
  function Harness() { const [open, setOpen] = React.useState(false); return h(React.Fragment, null, h('button', { onClick: () => setOpen(true) }, '카테고리 열기'), h(Drawer, { open, onClose: () => setOpen(false), onCollapse: () => collapsed++ }, h('button', null, '가이드 문서'))); }
  await render(h(Harness));
  assert.equal(document.querySelector('[role=dialog]'), null);
  button('카테고리 열기').focus(); await click('카테고리 열기');
  assert.equal(document.activeElement, button('모두 접기'));
  assert.equal(document.body.style.overflow, 'hidden');
  assert.notEqual(document.body.style.touchAction, 'none', 'touch scrolling inside the drawer must remain available');
  await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })));
  assert.equal(document.activeElement.getAttribute('aria-controls'), 'wiki-category-drawer');
  assert.equal(document.activeElement.getAttribute('aria-label'), '카테고리 닫기');
  await click('모두 접기'); assert.equal(collapsed, 1);
  await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.ok(document.querySelector('[data-state=closing]'), 'keep the panel mounted while it slides out');
  assert.equal(document.body.style.overflow, 'hidden');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 230)); });
  assert.equal(document.querySelector('[role=dialog]'), null);
  assert.equal(document.activeElement, button('카테고리 열기'));
  assert.equal(document.body.style.overflow, '');
});

test('reopening a closing category drawer cancels dismissal; reduced motion closes immediately', async () => {
  width = 1024;
  let setOpen;
  function Harness() { const [open, update] = React.useState(true); setOpen = update; return h(Drawer, { open, onClose: () => update(false), onCollapse() {} }, h('button', null, '가이드')); }
  await render(h(Harness));
  await click('카테고리 닫기');
  assert.ok(document.querySelector('[data-state=closing]'));
  await act(async () => setOpen(true));
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 230)); });
  assert.ok(document.querySelector('[role=dialog]'));
  assert.equal(document.querySelector('[data-state=closing]'), null);
  reducedMotion = true;
  await click('카테고리 닫기');
  assert.equal(document.querySelector('[role=dialog]'), null);
  assert.equal(document.body.style.overflow, '');
});

test('returning to a desktop screen dismisses the compact category drawer', async () => {
  width = 1366; let closed = 0;
  function Harness() { const [open, setOpen] = React.useState(true); return h(Drawer, { open, onClose: () => { closed++; setOpen(false); }, onCollapse() {} }, h('button', null, '가이드')); }
  await render(h(Harness)); assert.ok(document.querySelector('[role=dialog]'));
  await resize(1680); assert.equal(document.querySelector('[role=dialog]'), null); assert.ok(closed > 0);
});

test('compact TOC closes after navigation and desktop resize; scroll controls use the document scroll root', async () => {
  width = 375;
  const scrollRoot = document.createElement('div'); scrollRoot.id = 'wiki-scroll-root'; document.body.append(scrollRoot);
  Object.defineProperty(scrollRoot, 'scrollHeight', { value: 1200 });
  const calls = []; scrollRoot.scrollTo = value => calls.push(value);
  await render(h(Nav, { headings: [], docTitle: '가이드' }));
  await click('하단으로 이동'); await click('상단으로 이동'); assert.deepEqual(calls.map(call => call.top), [1200, 0]);
  button('목차 열기').focus(); await click('목차 열기'); assert.ok(document.querySelector('[role=dialog]'));
  await click('장비 안내로 이동'); assert.equal(document.querySelector('[role=dialog]'), null); assert.equal(document.activeElement, button('목차 열기'));
  await click('목차 열기'); await resize(1200); assert.equal(document.querySelector('[role=dialog]'), null); assert.equal(button('목차 열기'), undefined); assert.equal(document.body.style.overflow, '');
});
