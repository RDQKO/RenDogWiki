const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://wiki.test/wiki?id=74', pretendToBeVisual: true });
for (const key of ['window', 'document', 'Document', 'ShadowRoot', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'Range', 'Text', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'MutationObserver', 'File', 'FormData']) global[key] = dom.window[key];
Object.defineProperty(global, 'navigator', { configurable: true, value: dom.window.navigator });
global.IS_REACT_ACT_ENVIRONMENT = true;
global.requestAnimationFrame = window.requestAnimationFrame.bind(window);
global.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
global.getSelection = window.getSelection.bind(window);
global.getComputedStyle = window.getComputedStyle.bind(window);
const mediaReleases = [];
window.HTMLMediaElement.prototype.pause = function () { mediaReleases.push({ action: 'pause', video: this }); };
window.HTMLMediaElement.prototype.load = function () { mediaReleases.push({ action: 'load', video: this }); };
const React = require('react');
const { act } = require('react-dom/test-utils');
const { createRoot } = require('react-dom/client');
const { renderToString } = require('react-dom/server');
const globals = { window, document, HTMLElement, Element, Node, CustomEvent, getComputedStyle: window.getComputedStyle.bind(window), File, FormData,
  requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  fetch: (...args) => fetchMock(...args), alert: message => alerts.push(message), navigator: window.navigator };
let fetchMock = async () => new Response('{}');
let alerts = [];
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
const load = makeLoader({}, globals);
const { ModalCard } = load('app/components/common/Modal.tsx');
const ImageUploadModal = load('app/components/image/ImageUploadModal.tsx').default;
const CollapsibleBlock = load('app/components/wiki-render/collapsible/CollapsibleBlock.tsx').default;
const { revealCollapsedAncestors } = load('app/wiki/lib/collapsible.ts');
const h = React.createElement;

function loadCategoryManager() {
  const passthrough = ({ children }) => h(React.Fragment, null, children);
  const categoryLoad = makeLoader({
    '@dnd-kit/core': { DndContext: passthrough, closestCenter() {}, PointerSensor: class {}, useSensor() {}, useSensors: () => [] },
    '@dnd-kit/sortable': { ...require('@dnd-kit/sortable'), SortableContext: passthrough, useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef() {}, transform: null }) },
    '@/components/common/Header': { __esModule: true, default: () => null },
    '@/components/image/ImageSelectModal': { __esModule: true, default: () => null },
    '../../image/logo.png': { __esModule: true, default: { src: '/logo.png' } },
    'next/image': { __esModule: true, default: ({ src, ...props }) => h('img', { ...props, src: typeof src === 'string' ? src : src.src }) },
  }, { ...globals, localStorage: window.localStorage });
  return categoryLoad('app/manage/category/page.tsx').default;
}

async function openCategoryRename(onSave) {
  let category = { id: 51, name: '지역', parent_id: 0, order: 6, document_id: 275, icon: '', mode_tags: ['RPG'] };
  const requests = [];
  fetchMock = async (url, options = {}) => {
    if (String(url) === '/api/auth/me') return Response.json({ user: { role: 'admin' } });
    if (String(url).startsWith('/api/categories?')) return Response.json([category]);
    if (String(url).startsWith('/api/documents?')) return Response.json([]);
    assert.equal(url, '/api/categories/51'); assert.equal(options.method, 'PUT');
    const payload = JSON.parse(options.body); requests.push(payload);
    const response = await onSave(payload);
    if (response.ok) category = { ...category, ...payload };
    return response;
  };
  await render(h(loadCategoryManager()));
  const categoryButton = [...document.querySelectorAll('.category-label')].find(b => b.textContent.endsWith('지역'));
  assert.ok(categoryButton);
  await click(categoryButton);
  const input = document.getElementById('category-name');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, '지역·NPC');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await click(document.querySelector('button[title="저장"]'));
  return { requests, input: document.getElementById('category-name') };
}

test('category rename normalizes a legacy root before saving and refreshes the saved name', async () => {
  await cleanup();
  const { requests, input } = await openCategoryRename(async () => Response.json({ message: 'updated' }));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].name, '지역·NPC'); assert.equal(requests[0].parent_id, null);
  assert.equal(requests[0].document_id, 275); assert.deepEqual(requests[0].mode_tags, ['RPG']);
  assert.equal(input.value, '지역·NPC'); assert.deepEqual(alerts, []);
});

test('category rename shows API validation errors without discarding the edited name', async () => {
  await cleanup();
  const { input } = await openCategoryRename(async () => Response.json({ error: '대표 문서를 찾을 수 없습니다.' }, { status: 400 }));
  assert.equal(input.value, '지역·NPC');
  assert.deepEqual(alerts, ['대표 문서를 찾을 수 없습니다.']);
});

test('category rename catches network errors and retains the edited name', async () => {
  await cleanup();
  const { input } = await openCategoryRename(async () => { throw new Error('offline'); });
  assert.equal(input.value, '지역·NPC');
  assert.deepEqual(alerts, ['카테고리 저장에 실패했습니다.']);
});

let activeRoots = [];
async function render(element) {
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container); activeRoots.push({ root, container });
  await act(async () => { root.render(element); });
  return { container, rerender: async element => { await act(async () => root.render(element)); } };
}
async function cleanup() {
  load('app/wiki/lib/mediaListCache.ts').clearMediaListCache();
  await act(async () => { activeRoots.forEach(({ root }) => root.unmount()); });
  activeRoots.forEach(({ container }) => container.remove()); activeRoots = []; alerts = [];
}
async function click(button) { assert.ok(button, 'button exists'); await act(async () => button.dispatchEvent(new MouseEvent('click', { bubbles: true }))); }
function button(text) { return [...document.querySelectorAll('button')].find(el => el.textContent.trim() === text); }
function drop(target, files) { const event = new Event('drop', { bubbles: true, cancelable: true }); Object.defineProperty(event, 'dataTransfer', { value: { files } }); target.dispatchEvent(event); }
after(async () => { await cleanup(); dom.window.close(); });

test('the reader reserves compact paragraph spacing for blank text only', () => {
  const { renderReadNode } = load('app/wiki/lib/read/WikiReadNodeRenderer.tsx');
  const { compactReadContent } = load('app/wiki/lib/readRendererUtils.ts');
  const render = text => renderToString(renderReadNode({ type: 'paragraph', children: [{ text }] }));
  const command = render('서버에서 [/충전] 명령어를 통해 직접 캐시를 충전할 수 있습니다.');
  assert.match(command, /class="rd-chat-command"/);
  assert.doesNotMatch(command, /data-wiki-empty/);
  assert.doesNotMatch(render('구매/판매'), /data-wiki-empty/);
  assert.match(render(' \u200B '), /data-wiki-empty="true"/);

  const icon = { type: 'inline-image', url: '/images/item.png', children: [{ text: '' }] };
  const imageOnly = { type: 'paragraph', children: [{ text: '' }, icon, { text: '' }] };
  const link = { type: 'link-block', children: [{ text: '관련 글' }] };
  assert.equal(compactReadContent([link, imageOnly, link])[1], imageOnly);
});

test('legacy reader URLs become ID-only and the title offers only link copy, preserving heading targets', async () => {
  await cleanup();
  window.history.replaceState({}, '', '/wiki?path=34&title=미니보스&mode=마인팜');
  window.localStorage.setItem('wiki:mode', '마인팜');
  let params = new URLSearchParams(window.location.search), rerender;
  let copied = '';
  Object.defineProperty(window.navigator, 'clipboard', { configurable: true, value: { writeText: async value => { copied = value; } } });
  const oldScroll = window.HTMLElement.prototype.scrollTo;
  window.HTMLElement.prototype.scrollTo = function (value) { this.scrollTop = value.top; };
  window.scrollTo = () => {};
  const noop = () => null, mod = component => ({ __esModule: true, default: component });
  const docs = [{ id: 342, title: '미니보스', path: '82' }, { id: 184, title: '명령어', path: '87' }];
  const router = {
    push(url) { window.history.pushState({}, '', url); params = new URLSearchParams(window.location.search); rerender?.(); },
    replace(url) { window.history.replaceState({}, '', url); params = new URLSearchParams(window.location.search); rerender?.(); },
  };
  const readerLoad = makeLoader({
    '@/components/auth/AuthProvider': { useAuth: () => ({ user: null, canWrite: false, isAdmin: false }) },
    'next/navigation': { useRouter: () => router, useSearchParams: () => params },
    '@/components/common/Header': mod(noop), './CategoryTree': mod(noop), './Breadcrumb': mod(noop),
    './NpcGrid': mod(noop), './HeadGrid': mod(noop), './MobileWikiNav': mod(noop),
    './NpcDetailModal': mod(noop), './HeadDetailModal': mod(noop), './DocQuickBadges': mod(noop),
    './FaqList': { ...mod(noop), FaqDetailModal: noop },
    '@/components/wiki/FaqUpsertModal': mod(noop), '@/components/wiki/DocumentMetaBar': mod(noop),
    '@/wiki/lib/WikiReadRenderer': mod(({ onWikiNavigate }) => h('section', null,
      h('button', { id: 'id-only-reader-link', onClick: () => onWikiNavigate('/wiki?id=184') }, '명령어'),
      h('a', { id: 'id-only-heading-link', href: '/wiki?id=342#heading-target--0' }, '미니보스 단락'),
      h('h2', { id: 'heading-target--0' }, 'Target'))),
    '@fortawesome/react-fontawesome': { FontAwesomeIcon: noop },
  }, { ...globals, performance, Blob, URL, URLSearchParams });
  const requests = [];
  fetchMock = async raw => {
    const url = new URL(raw, 'https://wiki.test');
    if (url.pathname === '/api/bootstrap') return Response.json({ categories: [
      { id: 82, name: '보스', parent_id: null, mode_tags: [] },
      { id: 87, name: '서버 안내', parent_id: null, mode_tags: ['RPG'] },
    ], documents: docs });
    if (url.pathname === '/api/documents') {
      requests.push(url.search);
      const doc = docs.find(doc => doc.id === Number(url.searchParams.get('id')));
      assert.ok(doc, 'reader uses document ID');
      return Response.json({ ...doc, content: [{ type: 'paragraph', children: [{ text: '본문' }] }] });
    }
    return Response.json([]);
  };
  const Wiki = readerLoad('app/components/wiki/WikiPageInner.tsx').default;
  try {
    const ui = await render(h(Wiki, { user: null }));
    rerender = () => ui.rerender(h(Wiki, { user: null }));
    assert.equal(window.location.search, '?id=342');
    assert.deepEqual(requests, ['?id=342']);
    await click(document.querySelector('[aria-label="문서 링크 복사"]'));
    assert.equal(copied, 'https://wiki.test/wiki?id=342');
    await click(document.getElementById('id-only-reader-link'));
    assert.equal(window.location.search, '?id=184');
    assert.match(document.querySelector('.wiki-title-color').textContent, /명령어/);
    await click(document.getElementById('id-only-heading-link'));
    assert.equal(window.location.search, '?id=342');
    assert.equal(window.location.hash, '#heading-target--0');
    await click(document.querySelector('[aria-label="문서 링크 복사"]'));
    assert.equal(copied, 'https://wiki.test/wiki?id=342#heading-target--0');
    const titleActions = document.querySelectorAll('.wiki-content-title-row button');
    assert.deepEqual(Array.from(titleActions, button => button.getAttribute('aria-label')), ['문서 링크 복사']);
    assert.equal(window.localStorage.getItem('wiki:mode'), '마인팜', 'reader leaves saved mode preferences alone');
  } finally {
    await cleanup();
    window.HTMLElement.prototype.scrollTo = oldScroll;
    window.history.replaceState({}, '', '/wiki?id=74');
  }
});

test('an existing document can be edited with its ID alone while creation keeps the category path', async () => {
  await cleanup();
  let params = new URLSearchParams('id=342');
  let initial;
  const writeLoad = makeLoader({
    'next/navigation': { useSearchParams: () => params },
    '@/components/common/Header': { __esModule: true, default: () => null },
    '@/components/editor/SlateEditor': { __esModule: true, default: props => { initial = props.initialDoc; return h('div', null, '문서 편집'); } },
  }, globals);
  const requests = [];
  fetchMock = async raw => {
    if (raw === '/api/auth/me') return Response.json({ user: null });
    requests.push(raw);
    return Response.json({ id: 342, title: '미니보스', path: '82', content: [{ type: 'paragraph', children: [{ text: '보존할 본문' }] }] });
  };
  const Write = writeLoad('app/wiki/write/page.tsx').default;
  const ui = await render(h(Write));
  assert.equal(initial.id, 342); assert.equal(initial.path, '82'); assert.equal(initial.title, '미니보스');
  assert.deepEqual(requests, ['/api/documents?id=342&fresh=1']);
  params = new URLSearchParams('path=82');
  await ui.rerender(h(Write));
  assert.equal(initial.id, undefined); assert.equal(initial.path, '82');
  assert.equal(requests.length, 1, 'creating a document does not load another document');
  await cleanup();
});

test('reading shows categories regardless of their mode assignments and leaves the assignments intact', async () => {
  await cleanup();
  const categories = [
    { id: 1, name: 'RPG 분류', parent_id: null, mode_tags: ['RPG'] },
    { id: 2, name: '다른 서버 분류', parent_id: null, mode_tags: ['마인팜'] },
    { id: 3, name: '모드 미할당 분류', parent_id: null, mode_tags: [] },
  ];
  const before = JSON.stringify(categories);
  const noop = () => {};
  const Tree = load('app/components/wiki/CategoryTree.tsx').default;
  await render(h(Tree, {
    categories, categoryIdMap: Object.fromEntries(categories.map(x => [x.id, x])),
    categoryIdToPathMap: { 1: [1], 2: [2], 3: [3] },
    selectedDocId: null, selectedDocPath: null, selectedCategoryPath: null,
    setSelectedDocPath: noop, setSelectedDocId: noop, setSelectedDocTitle: noop,
    setSelectedCategoryPath: noop, setDocContent: noop, fetchDoc: noop,
    allDocuments: [], openPaths: [], closingMap: {}, closeTreeWithChildren: async () => {},
    togglePath: noop, handleArrowClick: noop, isPathOpen: () => false,
    isClosing: () => false, finalizeClose: noop, interactionReady: true,
  }));
  for (const category of categories) assert.ok(document.body.textContent.includes(category.name));
  assert.equal(JSON.stringify(categories), before);
  await cleanup();
});

test('the header never restores the document mode parameter from browser preferences', async () => {
  await cleanup();
  window.history.replaceState({}, '', '/wiki?id=74');
  window.localStorage.setItem('wiki:mode', '마인팜');
  const noop = () => null, mod = component => ({ __esModule: true, default: component });
  const headerLoad = makeLoader({
    '@/components/common/HamburgerMenu': mod(noop), '@/components/common/SearchBox': mod(noop),
    '@/components/common/ThemeToggle': mod(noop), '@/components/common/ImageStyleSelector': mod(noop),
    '@/components/wiki/DocBadgeModeSwitcher': mod(noop),
    'next/link': mod(({ children, href }) => h('a', { href }, children)),
    'next/image': mod(() => null), '@fortawesome/react-fontawesome': { FontAwesomeIcon: noop },
  }, globals);
  await render(h(headerLoad('app/components/common/Header.tsx').default, { user: null }));
  assert.equal(window.location.search, '?id=74');
  assert.equal(window.localStorage.getItem('wiki:mode'), '마인팜');
  await cleanup();
});

test('ID-only cards keep their document title and resolve legacy cards with one existing preview request', async () => {
  await cleanup();
  const requests = [], navigated = [];
  const cardLoad = makeLoader({ 'next/navigation': { useRouter: () => ({ push: href => navigated.push(href) }) } }, globals);
  const Card = cardLoad('app/wiki/lib/read/link/LinkCardReadAdapter.tsx').default;
  fetchMock = async raw => {
    requests.push(raw);
    return Response.json({ id: 1000, path: '66', title: '보존할 문서 이름', content: [], tags: [] });
  };
  const ui = await render(h(Card, { url: '/wiki?path=66&title=보존할_문서_이름&mode=RPG', onWikiNavigate: href => navigated.push(href) }));
  assert.equal(document.querySelector('a').getAttribute('href'), '/wiki?id=1000');
  assert.match(document.body.textContent, /보존할 문서 이름/);
  assert.equal(requests.length, 1, 'resolving title and ID reuses the icon/preview read');
  await click(document.querySelector('a'));
  assert.deepEqual(navigated, ['/wiki?id=1000']);
  await ui.rerender(h(Card, { url: '/wiki?id=1000', labelText: '직접 작성한 표시 문구', onWikiNavigate: href => navigated.push(href) }));
  assert.match(document.body.textContent, /직접 작성한 표시 문구/);
  assert.equal(requests.length, 1);
  await cleanup();
});

test('modal content and footer survive conflicting route CSS, scroll internally, and support server rendering', async () => {
  await cleanup();
  const css = document.createElement('style');
  css.textContent = fs.readFileSync('app/components/common/Modal.module.css', 'utf8').replace(/:global\(([^)]+)\)/g, '$1') + fs.readFileSync('app/wiki/css/wiki-final-polish.css', 'utf8') + '\n.rd-card-content,.rd-card-heading,.rd-card-button-wrapper{display:none!important;color:transparent!important}';
  document.head.append(css);
  assert.equal(renderToString(h(ModalCard, { open: true, title: '경고', onClose() {} }, '로그인이 필요합니다.')), '');
  const before = document.createElement('button'); document.body.append(before); before.focus();
  let closed = 0;
  const ui = await render(h(ModalCard, { open: true, title: '경고', onClose: () => closed++, actions: h('button', null, '확인') }, h('p', null, '로그인이 필요합니다.')));
  const panel = document.querySelector('[role="dialog"]');
  assert.ok(panel); assert.match(panel.textContent, /로그인이 필요합니다/);
  assert.notEqual(window.getComputedStyle(panel.querySelector('h2')).display, 'none');
  assert.equal(window.getComputedStyle(panel.querySelector('.content')).overflowY, 'auto');
  assert.equal(button('확인').parentElement.className, 'actions');
  assert.notEqual(window.getComputedStyle(button('확인')).display, 'none');
  const legacy = document.createElement('div'); legacy.style.cssText = 'position:fixed;z-index:100000';
  legacy.innerHTML = '<div><div>title</div><div><div>drop</div><div id=legacy-buttons><button>취소</button><button>업로드</button></div></div></div>';
  document.body.append(legacy);
  assert.notEqual(window.getComputedStyle(legacy.querySelector('#legacy-buttons')).display, 'none');
  legacy.remove();
  assert.equal(document.body.style.overflow, 'hidden');
  assert.equal(panel.contains(document.activeElement), true);
  const wheel = new Event('wheel', { bubbles: true, cancelable: true }); panel.querySelector('.content').dispatchEvent(wheel);
  assert.equal(wheel.defaultPrevented, false);
  await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.equal(closed, 1);
  await ui.rerender(h(ModalCard, { open: false, title: '경고', onClose() {} }));
  assert.equal(document.body.style.overflow, ''); assert.equal(document.activeElement, before);
  before.remove(); css.remove();
});

test('nested modal Escape affects only the top dialog and traps Tab', async () => {
  await cleanup();
  let parentClosed = 0;
  function Harness() {
    const [child, setChild] = React.useState(false);
    return h(ModalCard, { open: true, title: '부모', onClose: () => parentClosed++ },
      h('button', { onClick: () => setChild(true) }, '자식 열기'),
      h(ModalCard, { open: child, title: '자식', onClose: () => setChild(false), actions: h('button', null, '끝') }, h('button', null, '처음')));
  }
  await render(h(Harness)); await click(button('자식 열기'));
  assert.equal(document.querySelectorAll('[role="dialog"]').length, 2);
  const last = button('끝'); last.focus();
  await act(async () => last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })));
  assert.equal(document.activeElement.getAttribute('aria-label'), '닫기');
  await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.equal(document.querySelectorAll('[role="dialog"]').length, 1); assert.equal(parentClosed, 0);
  assert.equal(document.body.style.overflow, 'hidden');
});

test('weapon video uses the shared portal, stays absent while closed and restores focus on every close path', async () => {
  await cleanup();
  const VideoModal = load('app/components/common/VideoModal.tsx').default;
  assert.equal(renderToString(h(VideoModal, { open: true, url: '/weapon.mp4', onClose() {} })), '');
  function Harness() {
    const [open, setOpen] = React.useState(false);
    return h('div', { style: { transform: 'translateZ(0)', position: 'relative', zIndex: 1 } },
      h('button', { onClick: () => setOpen(true) }, '영상 열기'),
      h(VideoModal, { open, url: '/weapon.mp4', autoPlay: true, onClose: () => setOpen(false) }));
  }
  const ui = await render(h(Harness));
  const trigger = button('영상 열기');
  assert.equal(document.querySelector('video'), null);
  for (const closeWith of ['Escape', 'icon', 'backdrop']) {
    trigger.focus();
    await click(trigger);
    const panel = document.querySelector('[role="dialog"][aria-label="무기 영상"]');
    const overlay = panel.closest('[data-rdwiki-modal]');
    assert.ok(overlay.parentElement === document.body, 'escape the weapon card stacking context');
    assert.equal(ui.container.contains(panel), false);
    assert.equal(document.body.style.overflow, 'hidden');
    assert.doesNotMatch(panel.textContent, /공격 영상|닫기/);
    const close = panel.querySelector('button[aria-label="영상 닫기"]');
    assert.ok(close.querySelector('svg'));
    assert.ok(document.activeElement === close);
    const video = panel.querySelector('video');
    assert.equal(video.autoplay, true);
    assert.equal(video.controls, true);
    assert.equal(video.playsInline, true);
    await act(async () => video.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
    assert.ok(document.querySelector('video'), 'using playback controls does not dismiss the video');
    video.focus();
    await act(async () => video.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })));
    assert.ok(document.activeElement === close);
    if (closeWith === 'Escape') {
      await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    } else if (closeWith === 'icon') {
      await click(close);
    } else {
      await act(async () => overlay.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
    }
    assert.equal(document.querySelector('video'), null);
    assert.equal(document.body.style.overflow, '');
    assert.ok(document.activeElement === trigger);
  }
});

test('editor video preview keeps manual playback and closes once without dismissing its parent dialog', async () => {
  await cleanup();
  const { WeaponVideoModal } = load('app/components/editor/render/weapon/WeaponModals.tsx');
  let parentClosed = 0, videoClosed = 0;
  function Harness() {
    const [open, setOpen] = React.useState(false);
    return h(ModalCard, { open: true, title: '편집', onClose: () => parentClosed++ },
      h('button', { onClick: () => setOpen(true) }, '미리보기'),
      h(WeaponVideoModal, { open, url: '/weapon.mp4', onClose: () => { videoClosed++; setOpen(false); } }));
  }
  await render(h(Harness));
  const trigger = button('미리보기');
  trigger.focus();
  await click(trigger);
  assert.equal(document.querySelectorAll('[role="dialog"]').length, 2);
  assert.equal(document.querySelector('video'), null, 'opening the editor preview must not request the original');
  await click(document.querySelector('[aria-label="영상 재생"]'));
  const video = document.querySelector('video');
  assert.equal(video.autoplay, true, 'the explicit play click starts playback');
  assert.equal(document.querySelector('video').getAttribute('controlslist'), 'nodownload');
  await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
  assert.equal(videoClosed, 1);
  assert.equal(video.hasAttribute('src'), false, 'closing releases the media source');
  assert.ok(mediaReleases.some(entry => entry.video === video && entry.action === 'load'));
  assert.equal(parentClosed, 0);
  assert.equal(document.querySelectorAll('[role="dialog"]').length, 1);
  assert.equal(document.body.style.overflow, 'hidden');
  assert.ok(document.activeElement === trigger);
});

test('inline videos in read and edit mode stay source-free until play and release their source on removal', async () => {
  const MediaBlock = load('app/components/wiki-render/blocks/MediaBlock.tsx').default;
  for (const mode of ['read', 'edit']) {
    await cleanup();
    const props = { mode, kind: 'video', src: '/first.mp4', width: 480, height: 270 };
    assert.doesNotMatch(renderToString(h(MediaBlock, props)), /<video|src=/);
    const ui = await render(h(React.StrictMode, null, h(MediaBlock, props)));
    const play = document.querySelector('[aria-label="영상 재생"]');
    assert.ok(play); assert.equal(play.style.width, '480px');
    assert.equal(document.querySelector('video'), null);
    await click(play);
    const video = document.querySelector('video');
    assert.equal(video.getAttribute('src'), '/first.mp4', 'StrictMode preserves the activated source');
    assert.equal(video.getAttribute('preload'), 'none');
    assert.ok(video.controls && video.autoplay && video.playsInline);
    await ui.rerender(h(React.StrictMode, null, h(MediaBlock, { ...props, src: '/second.mp4' })));
    assert.equal(document.querySelector('video'), null, 'a new URL needs a new play request');
    assert.equal(video.hasAttribute('src'), false);
    assert.ok(mediaReleases.some(entry => entry.video === video && entry.action === 'pause'));
    assert.ok(mediaReleases.some(entry => entry.video === video && entry.action === 'load'));
  }
  await cleanup();
});

test('image drop updates the file list and persistent actions, then uploads and resets the modal', async () => {
  await cleanup();
  const uploaded = []; let resolveUpload; let request;
  fetchMock = (url, options) => { request = { url, options }; return new Promise(resolve => { resolveUpload = resolve; }); };
  function Harness() {
    const [open, setOpen] = React.useState(true);
    return h(ImageUploadModal, { open, folderId: 5, onClose: () => setOpen(false), onUploaded: files => uploaded.push(...files) });
  }
  await render(h(Harness));
  assert.ok(button('취소')); assert.equal(button('업로드').disabled, true);
  const image = new File(['image'], '드롭.png', { type: '', lastModified: 1 });
  await act(async () => drop(document.querySelector('label.custum-file-upload'), [image]));
  assert.match(document.body.textContent, /드롭.png/); assert.equal(button('업로드').disabled, false);
  assert.equal(button('업로드').parentElement.className, 'actions');
  await click(button('업로드'));
  assert.equal(request.url, '/api/image/upload'); assert.equal(request.options.body.get('folder_id'), '5');
  assert.equal(request.options.body.get('files').name, '드롭.png');
  assert.equal(document.querySelector('input[type="file"]').disabled, true);
  await act(async () => {
    drop(document.querySelector('label.custum-file-upload'), [new File(['later'], 'later.png')]);
    resolveUpload(new Response(JSON.stringify({ images: [{ id: 1, name: '드롭.png', url: '/local-image', folder_id: 5 }] }), { status: 200 }));
  });
  assert.equal(uploaded.length, 1); assert.equal(document.querySelector('[role="dialog"]'), null);
});

test('reader toggles regions, keeps its choice through rerenders, and TOC reveals all closed ancestors', async () => {
  await cleanup();
  const content = h(CollapsibleBlock, { title: '안쪽', defaultOpen: false }, h('h2', { id: 'heading-target--0' }, '목표'));
  const ui = await render(h(CollapsibleBlock, { title: '바깥', defaultOpen: false }, content));
  const [outer, inner] = document.querySelectorAll('details');
  assert.equal(outer.open, false); assert.equal(inner.open, false);
  outer.open = true;
  await ui.rerender(h(CollapsibleBlock, { title: '바깥', defaultOpen: false }, content));
  assert.equal(outer.open, true);
  outer.open = false; revealCollapsedAncestors(document.getElementById('heading-target--0'));
  assert.equal(outer.open, true); assert.equal(inner.open, true);
});

test('collapsible creation has no preview and submits the title and initial state only on confirmation', async () => {
  await cleanup();
  const Settings = load('app/components/editor/CollapsibleSettingsModal.tsx').default;
  const { Simulate } = require('react-dom/test-utils');
  let saved;
  const ui = await render(h(Settings, { open: true, onClose() {}, onSave: value => { saved = value; } }));
  const title = document.querySelector('[role=dialog] input[type=text], [role=dialog] input:not([type])');
  assert.equal(title.value, '제목');
  assert.equal(document.querySelector('[role=dialog] details'), null);
  assert.equal(document.querySelector('[role=dialog]').textContent.includes('문서 미리보기'), false);
  assert.equal(document.querySelector('input[value=open]').checked, true);
  await act(async () => Simulate.change(title, { target: { value: '입장 조건과 보상 안내' } }));
  await act(async () => Simulate.change(document.querySelector('input[value=closed]')));
  assert.equal(saved, undefined);
  await act(async () => document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), { title: '입장 조건과 보상 안내', defaultOpen: false });
  await ui.rerender(h(Settings, { open: false, initial: { title: '새 영역', defaultOpen: false }, onClose() {}, onSave() {} }));
  await ui.rerender(h(Settings, { open: true, initial: { title: '새 영역', defaultOpen: false }, onClose() {}, onSave() {} }));
  assert.equal(document.querySelector('input[value=closed]').checked, true);
  assert.equal(document.querySelector('[role=dialog] input:not([type])').value, '새 영역');
});

test('FAQ uses shared auth with null page user and exposes edit/delete only through context menu', async () => {
  await cleanup();
  const item = { id: 1, title: '테스트 질문', content: '답변', tags: [], uploader: '관리자' };
  let role = 'admin';
  const FaqList = makeLoader({ '@/components/auth/AuthProvider': { useAuth: () => ({ canWrite: role !== 'guest', isAdmin: role === 'admin' }) }, '@/components/wiki/FaqUpsertModal': { default: () => h('div', { 'data-edit-modal': true }, '편집 창'), __esModule: true } }, globals)('app/components/wiki/FaqList.tsx').default;
  fetchMock = async url => new Response(JSON.stringify(url.startsWith('/api/faq?') ? [item] : item));
  const ui = await render(h(FaqList, { user: null }));
  assert.ok(button('Q테스트 질문')); assert.equal(document.querySelector('.faq-inline-edit'), null);
  const row = document.querySelector('.faq-row');
  await act(async () => row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 })));
  assert.ok(button('질문 수정')); assert.ok(button('질문 삭제'));
  await click(button('질문 수정')); assert.ok(document.querySelector('[data-edit-modal]'));
  role = 'writer'; await ui.rerender(h(FaqList, { user: null }));
  await act(async () => row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  assert.ok(button('질문 수정')); assert.equal(button('질문 삭제'), undefined);
  role = 'guest'; await ui.rerender(h(FaqList, { user: null }));
  assert.equal(document.querySelector('[role="menu"]'), null);
});

test('direct management entry shows a complete denial dialog for guests and ordinary accounts', async () => {
  await cleanup();
  let loggedIn = false; let path;
  const Layout = makeLoader({
    '@/components/auth/AuthProvider': { useAuth: () => ({ loading: false, hydrated: true, canWrite: false, loggedIn }) },
    'next/navigation': { useRouter: () => ({ replace: value => { path = value; } }) },
  }, globals)('app/manage/layout.tsx').default;
  const ui = await render(h(Layout, null, '관리 내용'));
  assert.match(document.querySelector('[role="dialog"]').textContent, /로그인이 필요합니다/);
  assert.equal(document.body.textContent.includes('관리 내용'), false);
  await click(button('확인')); assert.equal(path, '/wiki');
  loggedIn = true; await ui.rerender(h(Layout, null, '관리 내용'));
  assert.match(document.querySelector('[role="dialog"]').textContent, /권한이 없습니다/);
});

test('a shared TOC opens once, modified link clicks stay native, and tree navigation resets to the top', async () => {
  await cleanup();
  window.history.replaceState({}, '', '/wiki?id=74#heading-target--0');
  let params = new URLSearchParams(window.location.search);
  const scrolls = [];
  const oldScrollTo = window.HTMLElement.prototype.scrollTo;
  const oldRect = window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.scrollTo = function (value) { this.scrollTop = value.top; scrolls.push({ id: this.id, top: value.top }); };
  window.scrollTo = value => { scrolls.push({ id: 'window', top: value.top }); };
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    const root = document.getElementById('wiki-scroll-root');
    const top = this.id === 'heading-target--0' ? 1000 - (root?.scrollTop ?? 0) : 0;
    return { top, left: 0, bottom: top + 30, right: 800, width: 800, height: 30, x: 0, y: top, toJSON() {} };
  };
  const noop = () => null;
  const mod = component => ({ __esModule: true, default: component });
  const docs = [{ id: 74, title: '일반 문서', path: 1, fullPath: [1] }, { id: 75, title: '자주 묻는 질문', path: 1, fullPath: [1], special: 'faq' }];
  let rerender;
  const router = { push(url) { window.history.pushState({}, '', url); params = new URLSearchParams(window.location.search); rerender?.(); }, replace(url) { window.history.replaceState({}, '', url); params = new URLSearchParams(window.location.search); rerender?.(); } };
  const Tree = props => h('nav', null, ...docs.map(doc => h('button', { key: doc.id, 'data-open-document': doc.id, onClick: () => props.fetchDoc([1], doc.title, doc.id, { history: 'push' }) }, `문서 ${doc.id}`)));
  const auth = { user: { id: 1, username: 'admin', email: '', minecraft_name: 'admin' }, canWrite: true, isAdmin: true };
  const wikiLoad = makeLoader({
    '@/components/auth/AuthProvider': { useAuth: () => auth },
    'next/navigation': { useRouter: () => router, useSearchParams: () => params },
    '@/components/common/Header': mod(noop), './CategoryTree': mod(Tree), './Breadcrumb': mod(noop),
    './NpcGrid': mod(noop), './HeadGrid': mod(noop), './MobileWikiNav': mod(noop),
    './NpcDetailModal': mod(noop), './HeadDetailModal': mod(noop), './DocQuickBadges': mod(noop),
    './FaqList': { ...mod(noop), FaqDetailModal: noop },
    '@/components/wiki/FaqUpsertModal': mod(noop),
    '@/wiki/lib/WikiReadRenderer': mod(() => h('section', null,
      h('h2', { id: 'heading-target--0' }, 'Target'),
      h('a', { href: '/wiki?id=75' }, h('span', { id: 'wiki-card-label' }, 'FAQ')))),
    '@fortawesome/react-fontawesome': { FontAwesomeIcon: () => null },
  }, { ...globals, performance, Blob, URL, URLSearchParams });
  const Wiki = wikiLoad('app/components/wiki/WikiPageInner.tsx').default;
  fetchMock = async raw => {
    const url = new URL(raw, 'https://wiki.test');
    if (url.pathname === '/api/bootstrap') return Response.json({ categories: [{ id: 1, name: '분류', parent_id: null }], documents: docs });
    if (url.pathname.startsWith('/api/documents')) {
      const id = Number(url.searchParams.get('id') || url.pathname.split('/').pop());
      const doc = docs.find(d => d.id === id) || docs[0];
      return Response.json({ ...doc, content: [{ type: 'heading-one', children: [{ text: 'Target' }] }, { type: 'paragraph', children: [{ text: 'body' }] }] });
    }
    return Response.json([]);
  };
  try {
    const ui = await render(h(Wiki, { user: null }));
    rerender = () => ui.rerender(h(Wiki, { user: null }));
    await act(async () => { await new Promise(r => setTimeout(r, 350)); });
    const root = document.getElementById('wiki-scroll-root'); assert.ok(root);
    root.style.overflowY = 'auto';
    Object.defineProperty(root, 'clientHeight', { configurable: true, value: 500 });
    Object.defineProperty(root, 'scrollHeight', { configurable: true, value: 2500 });
    assert.equal(window.location.hash, '#heading-target--0');
    assert.ok(scrolls.some(s => s.top === 928), 'shared heading scrolled with the header offset');
    const label = document.getElementById('wiki-card-label');
    for (const options of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
      // Cancel only after the delegated handler, so jsdom does not follow the link.
      let intercepted = true;
      document.addEventListener('click', e => { intercepted = e.defaultPrevented; e.preventDefault(); }, { once: true });
      await act(async () => label.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...options })));
      assert.equal(intercepted, false, JSON.stringify(options));
      assert.equal(window.location.search, '?id=74');
    }
    await act(async () => window.dispatchEvent(new CustomEvent('rdwiki:search-hash-nav', { detail: { domId: 'heading-target--0' } })));
    await act(async () => { await new Promise(r => setTimeout(r, 60)); });
    assert.equal(root.scrollTop, 928);
    assert.match(window.location.hash, /heading-target/);
    const before = scrolls.length;
    await click(document.querySelector('[data-open-document="74"]'));
    await act(async () => { await new Promise(r => setTimeout(r, 1250)); });
    assert.equal(window.location.hash, ''); assert.equal(root.scrollTop, 0);
    assert.equal(scrolls.slice(before).some(s => s.top > 0), false, 'reopening did not bounce back to the old heading');
    await click(document.querySelector('[data-open-document="75"]'));
    await act(async () => { await new Promise(r => setTimeout(r, 350)); });
    assert.ok(document.querySelector('button[aria-label="질문 추가"]'));
    assert.equal(document.querySelector('button[aria-label="질문 추가"]').closest('.wiki-doc-header').querySelector('h2').textContent.includes('자주 묻는 질문'), true);
  } finally {
    await cleanup();
    window.HTMLElement.prototype.scrollTo = oldScrollTo;
    window.HTMLElement.prototype.getBoundingClientRect = oldRect;
  }
});

test('media picker debounces typing and aborts obsolete folders, searches and closed requests', async () => {
  await cleanup();
  const Picker = load('app/components/image/ImageSelectModal.tsx').default;
  const { Simulate } = require('react-dom/test-utils');
  const pending = [], calls = [];
  const row = name => ({ id: 1, folder_id: 1, name, url: '/clip.mp4', mime_type: 'video/mp4' });
  fetchMock = (url, options = {}) => {
    calls.push(String(url));
    if (String(url).includes('/folder/list')) return Promise.resolve(Response.json([
      { id: 1, name: '첫 폴더', parent_id: null }, { id: 2, name: '둘째 폴더', parent_id: null },
    ]));
    if (String(url).includes('folder_id=2')) return Promise.resolve(Response.json([row('둘째 결과')]));
    return new Promise(resolve => pending.push({ url: String(url), signal: options.signal, resolve }));
  };
  const props = { open: true, onClose() {}, onSelectImage() {} };
  const ui = await render(h(Picker, props));
  await click([...document.querySelectorAll('button')].find(el => el.textContent.includes('첫 폴더')));
  const firstFolder = pending[0];
  await click([...document.querySelectorAll('button')].find(el => el.textContent.includes('둘째 폴더')));
  assert.equal(firstFolder.signal.aborted, true);
  await act(async () => firstFolder.resolve(Response.json([row('늦은 첫 결과')])));
  assert.ok(document.querySelector('button[title="둘째 결과"]'));
  assert.equal(document.querySelector('button[title="늦은 첫 결과"]'), null);
  const input = document.querySelector('input[placeholder="이미지/영상 이름 검색"]');
  for (const value of ['영', '영상', '영상 검색']) {
    await act(async () => Simulate.change(input, { target: { value } }));
  }
  assert.equal(calls.filter(url => url.includes('/search?')).length, 0);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
  assert.equal(calls.filter(url => url.includes('/search?')).length, 1);
  const firstSearch = pending[1];
  assert.equal(new URL(firstSearch.url, 'https://wiki.test').searchParams.get('q'), '영상 검색');
  await act(async () => Simulate.change(input, { target: { value: '새 검색' } }));
  assert.equal(firstSearch.signal.aborted, true);
  await act(async () => firstSearch.resolve(Response.json([row('늦은 검색 결과')])));
  assert.equal(document.querySelector('button[title="늦은 검색 결과"]'), null);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
  const secondSearch = pending[2];
  await ui.rerender(h(Picker, { ...props, open: false }));
  assert.equal(secondSearch.signal.aborted, true);
  await act(async () => secondSearch.resolve(Response.json([row('닫힌 검색 결과')])));
  assert.equal(document.querySelector('video'), null);
  await cleanup();
});

test('media picker uses a shared emoji without MP4 sources in folders, searches and selected previews', async () => {
  await cleanup();
  const Picker = load('app/components/image/ImageSelectModal.tsx').default;
  const { Simulate } = require('react-dom/test-utils');
  const rows = [
    { id: 1, folder_id: 1, name: '영상 종류 정보', url: '/opaque-video', mime_type: 'VIDEO/MP4' },
    { id: 2, folder_id: 1, name: '영상_초월_트리플스타.mp4', url: '/clip.MP4?v=1#preview', mime_type: null },
    { id: 3, folder_id: 1, name: '파일명 영상.mp4', url: '/opaque-legacy', mime_type: 'application/octet-stream' },
    { id: 4, folder_id: 1, name: '일반 그림.png', url: '/still.png', mime_type: 'image/png' },
  ];
  const requests = [], selected = []; let closed = 0;
  fetchMock = async url => {
    requests.push(String(url));
    return Response.json(String(url).includes('/folder/list') ? [{ id: 1, name: '영상 폴더', parent_id: null }] : rows);
  };
  await render(h(Picker, { open: true, onClose: () => closed++, onSelectImage: (...args) => selected.push(args) }));
  await click([...document.querySelectorAll('button')].find(el => el.textContent.includes('영상 폴더')));
  const checkGrid = () => {
    for (const row of rows.slice(0, 3)) {
      const tile = document.querySelector(`button[title="${row.name}"]`);
      assert.equal(tile?.querySelector('[role="img"][aria-label="영상"]').textContent, '🎬');
      assert.equal(tile.querySelector('img'), null, 'video URLs must never be rendered as images');
      assert.equal(tile.querySelector('[src]'), null, `no original URL for ${row.name}`);
    }
    assert.ok(document.querySelector('button[title="일반 그림.png"] img'));
  };
  checkGrid();
  await act(async () => Simulate.change(document.querySelector('input[placeholder="이미지/영상 이름 검색"]'), { target: { value: '영상' } }));
  assert.equal(requests.filter(url => url.includes('/api/image/search?')).length, 0, 'typing is debounced');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
  assert.ok(requests.some(url => url.includes('/api/image/search?')));
  checkGrid();
  await click(document.querySelector('button[title="영상_초월_트리플스타.mp4"]'));
  const preview = document.querySelector('button[title="영상_초월_트리플스타.mp4"]').closest('[role=dialog]').lastElementChild;
  assert.equal(preview.querySelector('[role="img"][aria-label="영상"]').textContent, '🎬');
  assert.equal(preview.querySelector('[src]'), null);
  assert.equal(document.querySelector('video'), null);
  await click(button('삽입'));
  assert.equal(closed, 1); assert.equal(selected.length, 1); assert.equal(selected[0][0], rows[1].url);
  assert.equal(selected[0][1], rows[1].name); assert.equal(selected[0][2].id, rows[1].id);
  await cleanup();
});

test('weapon context menu unassigns current and legacy videos, preserves the card and supports undo/redo', async () => {
  const { createEditor } = require('slate');
  const { withHistory } = require('slate-history');
  const { Slate, Editable, withReact } = require('slate-react');
  const { Simulate } = require('react-dom/test-utils');
  const Adapter = load('app/components/editor/render/weapon/WeaponEditorAdapter.tsx').default;
  const { resolveWeaponNode } = load('app/components/wiki-render/weapon/weaponNodeUtils.ts');
  for (const legacyOnly of [false, true]) {
    await cleanup();
    const requests = []; fetchMock = async (...args) => { requests.push(args); return Response.json({}); };
    const editor = withHistory(withReact(createEditor()));
    editor.isVoid = node => node.type === 'weapon-card';
    const card = { type: 'weapon-card', weaponType: 'epic', name: '보존할 무기', imageUrl: '/weapon.png',
      stats: [{ key: 'attack', value: '123' }], video: '/legacy.mp4', videoVersion: 2, videoUpdatedAt: '2026-12-03',
      ...(legacyOnly ? {} : { videoUrl: '/current.mp4' }), children: [{ text: '' }] };
    const initial = [card, { type: 'paragraph', children: [{ text: '다음 문단' }] }];
    const renderElement = props => props.element.type === 'weapon-card' ? h(Adapter, { ...props, editor }) : h('p', props.attributes, props.children);
    await render(h(Slate, { editor, value: initial, onChange() {} }, h(Editable, { renderElement })));
    await act(async () => Simulate.contextMenu(document.querySelector('[data-wiki-card-wrap]'), { clientX: 20, clientY: 30 }));
    await click(button('영상 할당 해제'));
    assert.equal(resolveWeaponNode(editor.children[0]).rawVideo, '');
    const saved = JSON.parse(JSON.stringify(editor.children));
    for (const field of ['videoUrl', 'video', 'videoVersion', 'videoUpdatedAt']) assert.equal(field in saved[0], false);
    const { video, videoUrl, videoVersion, videoUpdatedAt, ...remaining } = card;
    assert.deepEqual(saved[0], remaining); assert.deepEqual(saved[1], initial[1]);
    await act(async () => Simulate.contextMenu(document.querySelector('[data-wiki-card-wrap]')));
    assert.equal(button('영상 할당 해제'), undefined, 'an unassigned card has no unlink action');
    await click(button('무기 카드 복사').parentElement.parentElement); // dismiss the menu backdrop
    await act(async () => editor.undo());
    assert.equal(resolveWeaponNode(editor.children[0]).rawVideo, legacyOnly ? '/legacy.mp4' : '/current.mp4');
    await act(async () => editor.redo());
    assert.equal(resolveWeaponNode(editor.children[0]).rawVideo, '');
    assert.equal(requests.length, 0, 'unassigning must not delete or request the uploaded asset');
    await cleanup();
    const readOnlyEditor = withHistory(withReact(createEditor()));
    readOnlyEditor.isVoid = node => node.type === 'weapon-card';
    const readOnlyElement = props => props.element.type === 'weapon-card' ? h(Adapter, { ...props, editor: readOnlyEditor }) : h('p', props.attributes, props.children);
    await render(h(Slate, { editor: readOnlyEditor, value: saved, onChange() {} }, h(Editable, { readOnly: true, renderElement: readOnlyElement })));
    await act(async () => Simulate.contextMenu(document.querySelector('[data-wiki-card-wrap]')));
    assert.equal(button('무기 카드 삭제'), undefined, 'read-only cards must not open an editing menu');
    assert.equal(resolveWeaponNode(saved[0]).rawVideo, '', 'the saved card stays unassigned');
  }
  await cleanup();
});

test('upload UI accepts a MIME-empty 10MiB video through a direct POST and verifies completion before success', async () => {
  await cleanup(); const requests = [], uploaded = []; let completions = 0;
  fetchMock = async (url, options) => {
    requests.push({ url, options });
    if (url === 'https://s3.test/') return { type: 'opaque', status: 0 };
    const body = JSON.parse(options.body);
    if (body.action === 'prepare') return Response.json({ url: 'https://s3.test/', token: 'signed-intent', fields: { key: 'temporary.mp4', Policy: 'signed-policy' } });
    if (body.action === 'complete') {
      if (++completions === 1) return Response.json({ error: 'temporary failure' }, { status: 503 });
      return Response.json({ images: [{ id: 20, name: '공격.MP4', folder_id: 5, url: '/uploaded.mp4' }] });
    }
    throw new Error('unexpected request');
  };
  const file = new File([new Uint8Array(10 * 1024 * 1024)], '공격.MP4');
  await render(h(ImageUploadModal, { open: true, folderId: 5, initialFiles: [file], onClose() {}, onUploaded: images => uploaded.push(...images) }));
  assert.match(document.body.textContent, /영상 10MB 이하/);
  await click(button('업로드'));
  assert.equal(uploaded.length, 1); assert.equal(alerts.length, 0);
  const direct = requests.find(r => r.url === 'https://s3.test/');
  assert.equal(direct.options.mode, 'no-cors'); assert.equal(direct.options.credentials, 'omit');
  assert.equal([...direct.options.body.keys()].at(-1), 'file'); assert.equal(direct.options.body.get('file').size, file.size);
  assert.equal(completions, 2);
  for (const request of requests.filter(r => r.url.startsWith('/api/'))) {
    assert.equal(typeof request.options.body, 'string'); assert.ok(request.options.body.length < 1024);
  }
  await cleanup();
});

test('upload UI rejects videos over 10MiB and images over 3.9MiB before making requests', async () => {
  for (const [name, type, size, message] of [
    ['large.mp4', 'video/mp4', 10 * 1024 * 1024 + 1, /영상은 10MB/],
    ['large.png', 'image/png', 4 * 1024 * 1024, /이미지는 3.9MB/],
  ]) {
    await cleanup(); let called = false;
    fetchMock = async () => { called = true; return Response.json({}); };
    await render(h(ImageUploadModal, { open: true, folderId: 5, initialFiles: [new File([new Uint8Array(size)], name, { type })], onClose() {}, onUploaded() {} }));
    await click(button('업로드')); assert.equal(called, false); assert.match(alerts[0], message);
  }
  await cleanup();
});

test('failed direct transfers cancel staging and keep the video in the retry list', async () => {
  await cleanup(); const requests = []; let uploaded = false;
  fetchMock = async (url, options) => {
    if (url === 'https://s3.test/') throw new Error('network interrupted');
    const body = JSON.parse(options.body); requests.push(body.action);
    return Response.json(body.action === 'prepare' ? { url: 'https://s3.test/', token: 'intent', fields: { key: 'tmp' } } : { success: true });
  };
  await render(h(ImageUploadModal, { open: true, folderId: 5, initialFiles: [new File([new Uint8Array(5 * 1024 * 1024)], 'retry.mp4', { type: 'video/mp4' })], onClose() {}, onUploaded() { uploaded = true; } }));
  await click(button('업로드'));
  assert.deepEqual(requests, ['prepare', 'cancel']); assert.equal(uploaded, false);
  assert.match(document.body.textContent, /retry.mp4/); assert.equal(button('업로드').disabled, false);
  await cleanup();
});

test('real Slate editor creates, renames without changing default state, folds and unwraps without losing text', async () => {
  await cleanup();
  const { createEditor, Editor, Transforms, Node: SlateNode } = require('slate');
  const { withHistory } = require('slate-history');
  const { Slate, Editable, withReact } = require('slate-react');
  const { Simulate } = require('react-dom/test-utils');
  const { withCollapsible } = load('app/components/editor/helpers/collapsible.ts');
  const Insert = load('app/components/editor/CollapsibleInsertControl.tsx').default;
  const Adapter = load('app/components/editor/render/blocks/CollapsibleEditorAdapter.tsx').default;
  const editor = withCollapsible(withHistory(withReact(createEditor())));
  const initial = [{ type: 'paragraph', children: [{ text: 'alpha' }] }, { type: 'paragraph', children: [{ text: 'beta' }] }];
  const selectionRef = { current: null };
  const element = props => props.element.type === 'collapsible' ? h(Adapter, { ...props, editor }) : h('p', props.attributes, props.children);
  await render(h(Slate, { editor, value: initial, onChange() {} }, h(Insert, { editor, selectionRef }), h(Editable, { renderElement: element })));
  await act(async () => Transforms.select(editor, { anchor: { path: [0, 0], offset: 0 }, focus: { path: [1, 0], offset: 4 } }));
  await click(document.querySelector('[aria-label="펼침·접힘 영역 추가"]'));
  await act(async () => {
    Simulate.change(document.querySelector('input[type=radio][value=closed]'));
  });
  await act(async () => document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(editor.children[0].type, 'collapsible'); assert.equal(editor.children[0].defaultOpen, false);
  assert.equal(editor.children[0].title, '제목');
  assert.equal(SlateNode.string(editor.children[0]), 'alphabeta');
  assert.equal(document.querySelector('[data-wiki-collapsible="edit"] .hint').textContent, '접힘');
  await click(document.querySelector('[aria-label="펼침·접힘 영역 메뉴"]'));
  assert.deepEqual([...document.querySelectorAll('[role=menuitem]')].map(el => el.textContent.trim()),
    ['제목 변경', '기본 상태를 펼침으로', '아래에 빈 문단 생성', '영역 해제 (내용 유지)', '영역과 내용 삭제']);
  await click(button('제목 변경'));
  assert.equal(document.querySelector('[role=dialog] h2').textContent, '제목 변경');
  assert.equal(document.querySelector('[role=dialog] input[type=radio]'), null);
  await act(async () => Simulate.change(document.querySelector('[role=dialog] input:not([type])'), { target: { value: '  입장 조건  ' } }));
  await act(async () => document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(editor.children[0].title, '입장 조건');
  assert.equal(editor.children[0].defaultOpen, false, 'renaming must preserve the saved reader state');
  const reader = await render(h(CollapsibleBlock, editor.children[0], SlateNode.string(editor.children[0])));
  assert.equal(reader.container.querySelector('details').open, false);
  assert.equal(reader.container.querySelector('.label').textContent, '입장 조건');
  assert.match(reader.container.querySelector('.body').textContent, /alphabeta/);
  await click(document.querySelector('[aria-label="편집 영역 접기"]'));
  assert.equal(document.querySelector('[data-wiki-collapsible="edit"] .body').hidden, true);
  assert.equal(editor.selection, null);
  await click(document.querySelector('[aria-label="펼침·접힘 영역 메뉴"]'));
  await act(async () => document.querySelector('[role=menu]').dispatchEvent(new Event('scroll')));
  assert.ok(document.querySelector('[role=menu]'), 'scrolling a short-screen menu must keep it open');
  await click(button('기본 상태를 펼침으로'));
  assert.equal(editor.children[0].defaultOpen, true);
  assert.equal(document.querySelector('[data-wiki-collapsible="edit"] .hint').textContent, '펼침');
  await reader.rerender(h(CollapsibleBlock, editor.children[0], SlateNode.string(editor.children[0])));
  assert.equal(reader.container.querySelector('details').open, true);
  await click(document.querySelector('[aria-label="펼침·접힘 영역 메뉴"]'));
  await click(button('영역 해제 (내용 유지)'));
  assert.deepEqual(JSON.parse(JSON.stringify(editor.children)), initial);
  assert.equal(document.querySelector('[data-wiki-collapsible="edit"]'), null);
});

test('login state immediately grants management access and ignores a late signed-out /me response', async () => {
  await cleanup();
  let resolveOld; let current; let calls = 0;
  fetchMock = () => { calls++; return new Promise(resolve => { resolveOld = resolve; }); };
  const authLoad = makeLoader({}, globals);
  const { default: Provider, useAuth } = authLoad('app/components/auth/AuthProvider.tsx');
  function Probe() { current = useAuth(); return h('span', null, current.canWrite ? 'writer' : 'guest'); }
  await render(h(Provider, null, h(Probe)));
  const writer = { loggedIn: true, role: 'writer', user: { id: 1, username: 'writer', email: '', minecraft_name: 'Writer' } };
  await act(async () => current.setAuthFromPayload(writer));
  assert.equal(current.canWrite, true); assert.equal(current.loading, false);
  await act(async () => resolveOld(Response.json({ loggedIn: false, user: null, role: 'guest' })));
  assert.equal(current.canWrite, true); assert.equal(current.loggedIn, true);
  assert.equal(calls, 1, 'hydration must not issue another initial request');
});

test('forced auth refreshes are ordered and late responses cannot restore a logged-out session', async () => {
  await cleanup();
  const requests = []; let current;
  fetchMock = (url, options) => new Promise(resolve => requests.push({ resolve, signal: options.signal }));
  const { default: Provider, useAuth } = makeLoader({}, globals)('app/components/auth/AuthProvider.tsx');
  function Probe() { current = useAuth(); return null; }
  await render(h(Provider, null, h(Probe)));
  await act(async () => { void current.refreshAuth({ force: true }); });
  assert.equal(requests[0].signal.aborted, true);
  await act(async () => requests[1].resolve(Response.json({ loggedIn: true, role: 'admin', user: { id: 3, username: 'admin' } })));
  await act(async () => requests[0].resolve(Response.json({ loggedIn: false, user: null, role: 'guest' })));
  assert.equal(current.isAdmin, true);
  await act(async () => { void current.refreshAuth(); });
  await act(async () => current.clearAuth());
  await act(async () => requests[2].resolve(Response.json({ loggedIn: true, role: 'admin', user: { id: 3, username: 'admin' } })));
  assert.equal(current.loggedIn, false); assert.equal(current.isAdmin, false);
});

test('temporary auth errors preserve an established role and a later refresh recovers', async () => {
  await cleanup(); let current; let fail = false; let calls = 0;
  const payload = { loggedIn: true, role: 'writer', user: { id: 1, username: 'writer' } };
  fetchMock = async () => { calls++; return fail ? Response.json({ degraded: true }, { status: 503 }) : Response.json(payload); };
  const { default: Provider, useAuth } = makeLoader({}, globals)('app/components/auth/AuthProvider.tsx');
  function Probe() { current = useAuth(); return null; }
  await render(h(Provider, null, h(Probe)));
  assert.equal(current.canWrite, true); assert.equal(calls, 1);
  fail = true; await act(async () => current.refreshAuth());
  assert.equal(current.canWrite, true); assert.equal(current.degraded, true);
  fail = false; await act(async () => current.refreshAuth());
  assert.equal(current.canWrite, true); assert.equal(current.degraded, false);
});

test('login page applies the login response before navigating and pending initialization cannot undo it', async () => {
  await cleanup(); let current; let resolveOld; let destination; let refreshed = 0;
  const loginLoad = makeLoader({
    '@/components/common/Header': { __esModule: true, default: () => null },
    'next/link': { __esModule: true, default: props => h('a', { href: props.href }, props.children) },
    'next/navigation': { useRouter: () => ({ replace: url => { destination = url; }, refresh: () => refreshed++ }) },
  }, globals);
  const { default: Provider, useAuth } = loginLoad('app/components/auth/AuthProvider.tsx');
  const Login = loginLoad('app/login/page.tsx').default;
  const payload = { loggedIn: true, role: 'admin', user: { id: 3, username: 'admin', email: '', minecraft_name: 'Admin' } };
  fetchMock = async url => url === '/api/auth/login' ? Response.json(payload) : new Promise(resolve => { resolveOld = resolve; });
  function Probe() { current = useAuth(); return null; }
  await render(h(Provider, null, h(Probe), h(Login)));
  const { Simulate } = require('react-dom/test-utils');
  await act(async () => {
    Simulate.change(document.getElementById('username'), { target: { name: 'username', value: 'admin' } });
    Simulate.change(document.getElementById('password'), { target: { name: 'password', value: 'fixture-only' } });
  });
  await act(async () => document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.ok(destination?.startsWith('/wiki')); assert.equal(refreshed, 1); assert.equal(current.isAdmin, true);
  await act(async () => resolveOld(Response.json({ loggedIn: false, role: 'guest', user: null })));
  assert.equal(current.isAdmin, true);
});

test('management distinguishes a temporary permission lookup outage from access denial and retries', async () => {
  await cleanup(); let fail = true;
  fetchMock = async () => fail ? Response.json({ degraded: true }, { status: 503 }) : Response.json({ loggedIn: true, role: 'writer', user: { id: 1, username: 'writer' } });
  const authLoad = makeLoader({ 'next/navigation': { useRouter: () => ({ replace() {} }) } }, globals);
  const Provider = authLoad('app/components/auth/AuthProvider.tsx').default;
  const Layout = authLoad('app/manage/layout.tsx').default;
  await render(h(Provider, null, h(Layout, null, '관리 내용')));
  assert.match(document.body.textContent, /서버 연결 문제/);
  assert.equal(document.body.textContent.includes('권한이 없습니다'), false);
  fail = false; await click(button('다시 확인'));
  assert.match(document.body.textContent, /관리 내용/); assert.equal(document.querySelector('[role="dialog"]'), null);
});

test('document updated time belongs to the request tooltip and retries retain text and the submission key', async () => {
  await cleanup();
  let auth={loggedIn:false,loading:false,degraded:false,refreshAuth:async()=>{}},posts=[];
  const workflowLoad=makeLoader({
    '@/components/auth/AuthProvider':{useAuth:()=>auth},
    'next/link':{__esModule:true,default:props=>h('a',{href:props.href},props.children)},
  },{...globals,crypto:require('node:crypto').webcrypto});
  const Meta=workflowLoad('app/components/wiki/DocumentMetaBar.tsx').default;
  const ui=await render(h(Meta,{documentId:74,title:'테스트 문서',updatedAt:'2026-12-01T01:02:00Z'}));
  assert.equal(document.querySelector('[role=tooltip] time').textContent,'2026.12.01 10:02');
  assert.equal(document.querySelector('.meta'),null);
  assert.equal(document.getElementById(button('수정 요청').getAttribute('aria-describedby')).getAttribute('role'),'tooltip');
  await click(button('수정 요청'));assert.match(document.querySelector('[role=dialog]').textContent,/로그인하면/);
  assert.equal(document.querySelector('[role=dialog] a').parentElement.className,'actions');
  assert.equal(button('닫기').parentElement.className,'actions');
  assert.equal(document.querySelector('[role=dialog] a').getAttribute('href'),'/login?next=%2Fwiki%3Fid%3D74');
  await click(button('닫기'));
  auth={...auth,loggedIn:true};await ui.rerender(h(Meta,{documentId:74,title:'테스트 문서',updatedAt:'2026-12-01T01:02:00Z'}));
  await click(button('수정 요청'));
  assert.equal(document.querySelector('select'),null);assert.match(document.querySelector('form').textContent,/목차/);assert.equal(document.querySelectorAll('textarea').length,1);assert.equal(document.body.textContent.includes('수정 제안·참고 정보'),false);
  const {Simulate}=require('react-dom/test-utils');
  await act(async()=>Simulate.change(document.querySelector('textarea'),{target:{value:'실제 입장 조건과 문서의 수치가 서로 다릅니다.'}}));
  fetchMock=async(url,opts)=>{posts.push(JSON.parse(opts.body));return posts.length===1?Response.json({error:'일시적인 연결 오류'},{status:503}):Response.json({id:42},{status:201});};
  const submit=()=>document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  await act(async()=>submit());assert.match(document.body.textContent,/일시적인 연결 오류/);assert.match(document.querySelector('textarea').value,/입장 조건/);
  await act(async()=>submit());assert.equal(posts[0].clientRequestId,posts[1].clientRequestId);assert.equal(posts[1].documentId,74);
  assert.equal(document.querySelector('[role=dialog] a').getAttribute('href'),'/mypage?request=42');
});

test('revision uses the active tab or section, distinguishes repeated titles and submits the selection', async () => {
  await cleanup();
  const loadRevision = makeLoader({
    '@/components/auth/AuthProvider': { useAuth: () => ({ loggedIn: true }) },
    'next/link': { __esModule: true, default: props => h('a', { href: props.href }, props.children) },
  }, { ...globals, crypto: require('node:crypto').webcrypto });
  const Meta = loadRevision('app/components/wiki/DocumentMetaBar.tsx').default;
  const { extractHeadings } = loadRevision('app/wiki/lib/extractHeadings.ts');
  const nested = title => ({ type: 'guide-tab', title, children: [
    { type: 'heading-three', children: [{ text: '퀘스트 목록' }] },
  ] });
  const headings = extractHeadings([{ type: 'guide-tabs', children: [nested('일반'), nested('어려움')] }]);
  await render(h(Meta, { documentId: 74, title: '렌독퀘스트', headings, currentHeading: { current: headings[2].domId } }));
  await click(button('수정 요청'));
  const trigger = document.querySelector('form [aria-haspopup=listbox]');
  assert.equal(trigger.textContent, '어려움');
  await click(trigger);
  assert.equal(document.querySelector('form input'), null);
  const choices = [...document.querySelectorAll('form [role=option]')];
  assert.deepEqual(choices.map(row => row.firstChild.textContent), ['문서 전체','일반','퀘스트 목록 (1)','어려움','퀘스트 목록 (2)']);
  await click(choices[4]);
  await click(button('내용 보완'));
  await act(async () => require('react-dom/test-utils').Simulate.change(document.querySelector('textarea'),
    { target: { value: '두 번째 목록의 조건을 확인해주세요.' } }));
  let post;
  fetchMock = async (_, opts) => {
    post = JSON.parse(opts.body);
    return Response.json({id: 101}, {status: 201});
  };
  await act(async () => document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(post.section, '퀘스트 목록 (2)');
  assert.equal(post.kind, 'missing');
});

test('my page updates nicknames with newName and a degraded lookup does not redirect to login', async()=>{
  await cleanup();let calls=[],destination;
  let auth={user:{id:1,username:'writer',email:'writer@example.test',minecraft_name:'Writer',role:'writer'},role:'writer',loggedIn:true,loading:false,hydrated:true,degraded:false,clearAuth(){},refreshAuth:async()=>{},setAuthFromPayload(payload){auth={...auth,...payload};}};
  const workflowLoad=makeLoader({
    '@/components/auth/AuthProvider':{useAuth:()=>auth},
    '@/components/common/Header':{__esModule:true,default:()=>null},
    '@/components/common/ManagedImage':{__esModule:true,default:props=>h('img',props)},
    'next/link':{__esModule:true,default:props=>h('a',{href:props.href},props.children)},
    'next/navigation':{useRouter:()=>({push:url=>destination=url})},
  },{...globals,TextEncoder});
  fetchMock=async(url,opts)=>{if(url==='/api/profile/minecraft-name'){calls.push(JSON.parse(opts.body));return Response.json({message:'변경 완료',user:{...auth.user,minecraft_name:'NewWriter'}});}return Response.json({items:[],counts:{},nextCursor:null});};
  const Page=workflowLoad('app/mypage/page.tsx').default;const ui=await render(h(Page));
  await click(button('닉네임 변경'));
  const {Simulate}=require('react-dom/test-utils');await act(async()=>Simulate.change(document.querySelector('[role=dialog] input'),{target:{value:'NewWriter'}}));
  await act(async()=>document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  assert.deepEqual(calls,[{newName:'NewWriter'}]);assert.match(document.body.textContent,/NewWriter/);
  auth={...auth,degraded:true};await ui.rerender(h(Page));assert.equal(destination,undefined);assert.match(document.body.textContent,/확인이 지연/);
});

test('image manager global filters keep folder paths and external drops reach the upload modal',async()=>{
  await cleanup();window.localStorage.clear();const urls=[];
  const workflowLoad=makeLoader({
    '@/components/auth/AuthProvider':{useAuth:()=>({user:{id:1,minecraft_name:'Writer',role:'writer'},role:'writer'})},
    '@/components/common/Header':{__esModule:true,default:()=>null},
    '@/components/common/ManagedImage':{__esModule:true,default:props=>h('img',props)},
    'next/link':{__esModule:true,default:props=>h('a',{href:props.href},props.children)},
  },globals);
  fetchMock=async url=>{urls.push(String(url));if(String(url).includes('/folder/list'))return Response.json([{id:1,name:'상위',parent_id:null,uploader:'Writer'},{id:2,name:'무기',parent_id:1,uploader:'Writer'}]);return Response.json({items:String(url).includes('scope=all')?[{id:1,name:'검.png',folder_id:2,url:'/local.png',mime_type:'image/png',uploader:'Writer',variant_styles:['3d']}]:[],total:String(url).includes('scope=all')?1:0,nextOffset:null});};
  const Page=workflowLoad('app/manage/image/page.tsx').default;await render(h(Page));
  const {Simulate}=require('react-dom/test-utils');
  await act(async()=>Simulate.change(document.querySelector('[aria-label="미디어 검색 범위"]'),{target:{value:'all'}}));
  assert.ok(urls.some(url=>url.includes('scope=all')));assert.match(document.querySelector('.image-explorer-thumbnail').textContent,/3D/);assert.match(document.querySelector('.image-explorer-thumbnail').textContent,/상위 \/ 무기/);
  const folderButton=[...document.querySelectorAll('.folder-btn')].find(el=>el.querySelector('.folder-name')?.textContent==='상위');await click(folderButton);
  const area=document.querySelector('.image-explorer-filelist-outer');
  await act(async()=>drop(area,[]));assert.equal(document.querySelector('[role=dialog]'),null,'an internal drag must not open file upload');
  await act(async()=>drop(area,[new File(['pixels'],'드롭 전달.png',{type:'image/png'})]));
  assert.match(document.querySelector('[role=dialog]').textContent,/드롭 전달.png/);assert.equal(button('업로드').disabled,false);
});

test('image folders start collapsed on every entry while manual expansion and folder search still work', async () => {
  await cleanup();
  window.localStorage.clear();
  window.localStorage.setItem('imgmgr.treeState', JSON.stringify({ 1: true, 2: true }));
  const folders = [
    { id: 1, name: '상위', parent_id: null, uploader: 'Writer' },
    { id: 2, name: '무기', parent_id: 1, uploader: 'Writer' },
    { id: 3, name: '하위 검', parent_id: 2, uploader: 'Writer' },
  ];
  fetchMock = async url => Response.json(String(url).includes('/folder/list') ? folders : { items: [], total: 0, nextOffset: null });
  const imageLoad = makeLoader({
    '@/components/auth/AuthProvider': { useAuth: () => ({ user: { id: 1, minecraft_name: 'Writer' }, role: 'writer' }) },
    '@/components/common/Header': { __esModule: true, default: () => null },
    '@/components/common/ManagedImage': { __esModule: true, default: props => h('img', props) },
  }, globals);
  const Page = imageLoad('app/manage/image/page.tsx').default;
  const visibleFolders = () => [...document.querySelectorAll('.folder-list .folder-name')].map(el => el.textContent);
  await render(h(Page));
  assert.deepEqual(visibleFolders(), ['상위'], 'ignore the legacy saved expansion state');
  await click(document.querySelector('.folder-tree-arrowbtn'));
  assert.deepEqual(visibleFolders(), ['상위', '무기']);
  await cleanup();
  await render(h(Page));
  assert.deepEqual(visibleFolders(), ['상위'], 'a new page entry resets manually expanded branches');
  const { Simulate } = require('react-dom/test-utils');
  const search = document.querySelector('[aria-label="폴더 검색"]');
  await act(async () => Simulate.change(search, { target: { value: '하위 검' } }));
  assert.deepEqual(visibleFolders(), ['상위', '무기', '하위 검']);
  await act(async () => Simulate.change(search, { target: { value: '' } }));
  assert.deepEqual(visibleFolders(), ['상위']);
  window.localStorage.clear();
});

test('favorite folders reveal direct children and scroll only the explorer, including repeat clicks and filtered trees', async () => {
  await cleanup();
  window.localStorage.clear();
  window.localStorage.setItem('imgmgr.favoriteFolders.v1', JSON.stringify([3, 8]));
  const folders = [
    { id: 1, name: '아이템', parent_id: null },
    { id: 2, name: '무기', parent_id: 1 },
    { id: 3, name: '즐겨찾는 무기', parent_id: 2 },
    { id: 4, name: '검', parent_id: 3 },
    { id: 5, name: '검의 하위', parent_id: 4 },
    { id: 6, name: '활', parent_id: 3 },
    { id: 7, name: '활의 하위', parent_id: 6 },
    { id: 8, name: '단일 폴더', parent_id: null },
    { id: 20, name: '다른 분류', parent_id: null },
    { id: 21, name: '다른 하위', parent_id: 20 },
  ];
  fetchMock = async url => Response.json(String(url).includes('/folder/list') ? folders : { items: [], total: 0, nextOffset: null });
  const imageLoad = makeLoader({
    '@/components/auth/AuthProvider': { useAuth: () => ({ user: { id: 1, minecraft_name: 'Writer' }, role: 'writer' }) },
    '@/components/common/Header': { __esModule: true, default: () => null },
    '@/components/common/ManagedImage': { __esModule: true, default: props => h('img', props) },
  }, globals);
  const Page = imageLoad('app/manage/image/page.tsx').default;
  const visible = () => [...document.querySelectorAll('.folder-list .folder-name')].map(el => el.textContent);
  const row = id => document.querySelector(`[data-folder-id="${id}"]`);
  const expand = id => click(row(id).querySelector('.folder-tree-arrowbtn'));
  const favorite = name => document.querySelector(`.favorite-folder-badge[aria-label="${name} 폴더 열기"]`);
  const oldRect = window.HTMLElement.prototype.getBoundingClientRect;
  const oldPageScroll = document.documentElement.scrollTop;
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    const rect = oldRect.call(this);
    if (this.classList.contains('folder-tree-scroll')) return { ...rect, top: 100 };
    if (this.dataset.folderId) {
      const scroller = this.closest('.folder-tree-scroll');
      return { ...rect, top: 100 + (Number(this.dataset.folderId) === 8 ? 1500 : 900) - scroller.scrollTop };
    }
    return rect;
  };
  try {
    await render(h(Page));
    assert.deepEqual(visible(), ['아이템', '단일 폴더', '다른 분류']);
    await expand(20);
    document.documentElement.scrollTop = 400;
    const scroller = document.querySelector('.folder-tree-scroll');
    scroller.scrollTop = 40;
    await click(favorite('즐겨찾는 무기'));
    assert.deepEqual(visible(), ['아이템', '무기', '즐겨찾는 무기', '검', '활', '단일 폴더', '다른 분류', '다른 하위']);
    assert.equal(row(3).querySelector('.folder-tree-arrowbtn').getAttribute('aria-expanded'), 'true');
    assert.equal(scroller.scrollTop, 888);
    assert.equal(document.documentElement.scrollTop, 400);
    await expand(4);
    await expand(6);
    assert.ok(visible().includes('검의 하위'));
    assert.ok(visible().includes('활의 하위'));
    scroller.scrollTop = 0;
    await click(favorite('즐겨찾는 무기'));
    assert.equal(scroller.scrollTop, 888, 'repeat selection still reveals the target');
    assert.equal(visible().includes('검의 하위'), false);
    assert.equal(visible().includes('활의 하위'), false);
    assert.ok(visible().includes('다른 하위'), 'unrelated branches keep their state');
    const { Simulate } = require('react-dom/test-utils');
    const search = document.querySelector('[aria-label="폴더 검색"]');
    await act(async () => Simulate.change(search, { target: { value: '없는 폴더' } }));
    assert.equal(row(3), null);
    await click(favorite('즐겨찾는 무기'));
    assert.equal(search.value, '');
    assert.ok(visible().includes('검'));
    assert.equal(visible().includes('검의 하위'), false);
    assert.equal(scroller.scrollTop, 888);
    await click(favorite('단일 폴더'));
    assert.ok(row(8).querySelector('.folder-btn').classList.contains('active'));
    assert.equal(scroller.scrollTop, 1488);
    assert.equal(document.documentElement.scrollTop, 400);
    await cleanup();
    await render(h(Page));
    assert.deepEqual(visible(), ['아이템', '단일 폴더', '다른 분류'], 'page entry still starts collapsed');
  } finally {
    await cleanup();
    window.HTMLElement.prototype.getBoundingClientRect = oldRect;
    document.documentElement.scrollTop = oldPageScroll;
    window.localStorage.clear();
  }
});

test('wiki-styled listbox stays inside the dialog and Escape closes the list before the dialog',async()=>{
 await cleanup();let closed=0,selected='error';
 const selectLoad=makeLoader({},globals),Select=selectLoad('app/components/common/WikiSelect.tsx').default;
 function Harness(){const [value,setValue]=React.useState('error');return h(ModalCard,{open:true,title:'선택 검증',onClose:()=>closed++},h(Select,{label:'요청 유형',value,onChange:value=>{selected=value;setValue(value);},options:[{value:'error',label:'내용 오류'},{value:'outdated',label:'오래된 정보'}]}));}
 await render(h(Harness));const trigger=document.querySelector('[aria-haspopup=listbox]');
 await act(async()=>trigger.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true})));
 assert.ok(document.querySelector('[role=listbox]'));assert.equal(document.activeElement.getAttribute('role'),'listbox');assert.equal(document.querySelector('select'),null);
 await act(async()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})));
 assert.equal(document.querySelector('[role=listbox]'),null);assert.equal(closed,0);assert.equal(document.activeElement,trigger);
 await click(trigger);await act(async()=>{document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));});
 await act(async()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})));
 assert.equal(selected,'outdated');assert.match(trigger.textContent,/오래된 정보/);assert.equal(document.querySelector('[role=listbox]'),null);
});

test('Tab from an open listbox preserves the modal focus order in both directions', async () => {
  await cleanup();
  const selectLoad = makeLoader({}, globals);
  const Select = selectLoad('app/components/common/WikiSelect.tsx').default;
  await render(h(ModalCard, { open: true, title: '선택 검증', onClose() {} },
    h(Select, { label: '요청 유형', value: 'error', onChange() {}, options: [{ value: 'error', label: '내용 오류' }] })));
  const panel = document.querySelector('[role=dialog]');
  const trigger = panel.querySelector('[aria-haspopup=listbox]');
  const close = panel.querySelector('[aria-label="닫기"]');

  await click(trigger);
  const forward = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
  await act(async () => document.activeElement.dispatchEvent(forward));
  assert.equal(document.querySelector('[role=listbox]'), null);
  assert.equal(forward.defaultPrevented, true, 'the last control must reach the modal Tab trap');
  assert.equal(document.activeElement, close, 'forward Tab wraps to the first dialog control');

  await click(trigger);
  const backward = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
  await act(async () => document.activeElement.dispatchEvent(backward));
  assert.equal(document.querySelector('[role=listbox]'), null);
  assert.equal(backward.defaultPrevented, false, 'Shift+Tab can continue to the preceding dialog control');
  assert.equal(document.activeElement, trigger, 'restore the trigger before the browser moves focus');
});

test('hamburger hides management from guests and ordinary members and shows one pending badge for staff',async()=>{
 await cleanup();let pending=3;const urls=[];
 let auth={user:null,role:'guest',loggedIn:false,loading:false,hydrated:true,degraded:false,refreshAuth:async()=>{}};
 fetchMock=async url=>{urls.push(String(url));return Response.json(String(url).includes('/summary')?{pending}:{uuid:'0123456789abcdef0123456789abcdef'});};
 const menuLoad=makeLoader({
  '@/components/auth/AuthProvider':{useAuth:()=>auth},
  'next/link':{__esModule:true,default:props=>h('a',{href:props.href,onClick:props.onClick,'aria-label':props['aria-label']},props.children)},
  'next/image':{__esModule:true,default:props=>h('img',{src:props.src,alt:props.alt})},
 },globals);
 const Menu=menuLoad('app/components/common/HamburgerMenu.tsx').default,props={isOpen:true,isLoggedIn:false,onClose(){},onLogout(){}};
 const ui=await render(h(Menu,props));assert.equal(document.querySelector('[aria-label="관리 도구"]'),null);assert.equal(urls.some(url=>url.includes('/summary')),false);
 auth={...auth,loggedIn:true,user:{id:4,minecraft_name:'Reader',username:'reader'}};await ui.rerender(h(Menu,props));assert.match(document.body.textContent,/Reader님/);assert.match(document.body.textContent,/계정 설정과 내 수정 요청/);assert.equal(document.querySelector('[aria-label="관리 도구"]'),null);assert.equal(urls.some(url=>url.includes('/summary')),false);
 auth={...auth,role:'writer',user:{id:1,minecraft_name:'Writer',username:'writer'}};await ui.rerender(h(Menu,props));
 assert.equal(document.querySelectorAll('a[href="/manage/requests"]').length,1);assert.equal(document.querySelector('.pendingBadge').textContent,'3');assert.match(document.querySelector('a[href="/manage/requests"]').getAttribute('aria-label'),/미처리 3건/);
 assert.equal(urls.filter(url=>url.includes('/summary')).length,1);await ui.rerender(h(Menu,{...props,username:'ignored'}));assert.equal(urls.filter(url=>url.includes('/summary')).length,1);
 pending=2;await act(async()=>window.dispatchEvent(new CustomEvent('rdwiki-revision-requests-changed')));assert.equal(document.querySelector('.pendingBadge').textContent,'2');
});

test('my page omits recovery links and requires confirmed deletion',async()=>{
 await cleanup();const calls=[];let cleared=0;
 let auth={user:{id:2,username:'other',email:'other@example.test',minecraft_name:'Other'},role:'writer',loggedIn:true,loading:false,hydrated:true,degraded:false,refreshAuth:async()=>{},setAuthFromPayload(){},clearAuth(){cleared++;auth={...auth,user:null,loggedIn:false,role:'guest'};}};
 const pageLoad=makeLoader({
  '@/components/auth/AuthProvider':{useAuth:()=>auth},
  '@/components/common/Header':{__esModule:true,default:()=>null},
  '@/components/common/ManagedImage':{__esModule:true,default:props=>h('img',props)},
  'next/link':{__esModule:true,default:props=>h('a',{href:props.href},props.children)},
  'next/navigation':{useRouter:()=>({push(){}})},
 },{...globals,TextEncoder});
 fetchMock=async(url,options)=>{if(options?.method){calls.push({url,options});return Response.json({message:'완료'});}return Response.json({items:[],counts:{},nextCursor:null});};
 const Page=pageLoad('app/mypage/page.tsx').default;await render(h(Page));assert.equal(document.body.textContent.includes('로그인 해제'),false);
 assert.equal(button('아이디 찾기'),undefined);assert.equal(button('비밀번호 찾기'),undefined);
 await click(button('회원 탈퇴'));const danger=document.querySelector('[role=dialog] .rd-btn.danger');assert.equal(danger.disabled,true);
 const {Simulate}=require('react-dom/test-utils');await act(async()=>{Simulate.change(document.querySelector('[role=dialog] input[type=password]'),{target:{value:'OriginalPass123!'}});Simulate.change(document.querySelector('[role=dialog] input[type=checkbox]'),{target:{checked:true}});});assert.equal(danger.disabled,false);
 await act(async()=>document.querySelector('[role=dialog] form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 assert.equal(calls[0].url,'/api/auth/me');assert.equal(calls[0].options.method,'DELETE');assert.deepEqual(JSON.parse(calls[0].options.body),{password:'OriginalPass123!',confirm:true});assert.equal(cleared,1);assert.match(document.body.textContent,/회원 탈퇴가 완료/);assert.equal(document.body.textContent.includes('other@example.test'),false);
});

test('reset page consumes its fragment once under StrictMode and keeps the reset token out of the URL',async()=>{
 await cleanup();window.history.replaceState({},'',`/account/reset#token=${'a'.repeat(43)}`);let payload,cleared=0;
 const resetLoad=makeLoader({
  '@/components/auth/AuthProvider':{useAuth:()=>({user:null,clearAuth:()=>cleared++})},
  '@/components/common/Header':{__esModule:true,default:()=>null},
  'next/link':{__esModule:true,default:props=>h('a',{href:props.href},props.children)},
 },{...globals,TextEncoder});
 fetchMock=async(url,options)=>{payload=JSON.parse(options.body);assert.equal(url,'/api/auth/reset-password');return Response.json({message:'완료'});};
 const Page=resetLoad('app/account/reset/page.tsx').default;await render(h(React.StrictMode,null,h(Page)));assert.equal(window.location.hash,'');assert.equal(document.querySelectorAll('input[type=password]').length,2);
 const {Simulate}=require('react-dom/test-utils');await act(async()=>{for(const input of document.querySelectorAll('input[type=password]'))Simulate.change(input,{target:{value:'FreshPassword123!'}});});await act(async()=>document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 assert.equal(payload.token,'a'.repeat(43));assert.equal(payload.newPassword,'FreshPassword123!');assert.equal(cleared,1);assert.match(document.body.textContent,/비밀번호 재설정 완료/);assert.equal(document.querySelector('a').getAttribute('href'),'/login');window.history.replaceState({},'','/wiki?id=74');
});
