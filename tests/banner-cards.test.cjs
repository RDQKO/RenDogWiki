const assert = require('node:assert/strict');
const { test, after } = require('node:test');
const { createEditor, Editor, Transforms } = require('slate');
const { withHistory } = require('slate-history');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://wiki.test/wiki?id=1', pretendToBeVisual: true });
for (const key of ['window', 'document', 'Document', 'ShadowRoot', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'Range', 'Text', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle']) global[key] = key === 'getComputedStyle' ? dom.window.getComputedStyle.bind(dom.window) : dom.window[key];
Object.defineProperty(global, 'navigator', { configurable: true, value: window.navigator });
global.requestAnimationFrame = window.requestAnimationFrame.bind(window);
global.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
global.getSelection = window.getSelection.bind(window);
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { act, Simulate } = require('react-dom/test-utils');
const { createRoot } = require('react-dom/client');
const { renderToStaticMarkup } = require('react-dom/server');
const h = React.createElement;
const mod = value => ({ __esModule: true, default: value });
const globals = { window, document, HTMLElement, Element, Node, CustomEvent, getComputedStyle, navigator: window.navigator };
let mediaSelect;
const load = makeLoader({
  '@/wiki/lib/db': {},
  '@/components/image/ImageReplacementProvider': { useResolvedImage: value => value },
  '@/components/image/ImageSelectModal': mod(({ open, onSelectImage }) => { mediaSelect = onSelectImage; return open ? h('div', { 'data-media-picker': true }, '이미지 목록') : null; }),
}, globals);
const { normalizeBannerRow, bannerPalette, bannerContrast, safeBannerUrl } = load('app/components/wiki-render/banner/bannerCardModel.ts');
const { insertBannerRow, updateBannerRow, manageBannerRow } = load('app/components/editor/helpers/bannerCards.ts');
const BannerCardRow = load('app/components/wiki-render/banner/BannerCardRow.tsx').default;
const Settings = load('app/components/editor/BannerCardSettingsModal.tsx').default;
const { parseDocumentContent } = load('app/wiki/lib/documentInput.ts');
const { buildDocumentSearchSections } = load('app/wiki/lib/documentSearchIndex.ts');
const plain = value => JSON.parse(JSON.stringify(value));
const p = text => ({ type: 'paragraph', children: [{ text }] });
const card = (title, id) => ({ title, subtitle: '준비물과 이용 방법', url: '/wiki?id=' + id, iconUrl: '/images/icon.png', bannerUrl: '/images/banner.webp', badge: '처음이라면 여기부터!' });
const row = columns => normalizeBannerRow({ columns, accentColor: '#b483c4', cards: [card('가이드', 355), card('퀘스트', 271)] });
function editorWith(children) { const e = withHistory(createEditor()); e.isVoid = node => node.type === 'banner-card-row'; e.children = plain(children); return e; }

test('banner data survives document serialization and rejects executable URLs from pasted nodes', () => {
  const value = row(2);
  assert.deepEqual(plain(parseDocumentContent(JSON.stringify([value]))), plain([value]));
  assert.equal(value.cards.length, 2);
  assert.equal(normalizeBannerRow({ ...value, columns: 1 }).cards.length, 1);
  for (const url of ['javascript:alert(1)', 'data:text/html,hi', '//evil.test/image', '/\\evil.test/image', 'https://name:password@evil.test']) assert.equal(safeBannerUrl(url), '', url);
  assert.equal(safeBannerUrl('/wiki?id=355#heading-start'), '/wiki?id=355#heading-start');
  assert.equal(safeBannerUrl('https://media.test/video.mp4', true), '');
  assert.equal(normalizeBannerRow({ cards: [{ ...card('test', 1), url: 'javascript:alert(1)' }], accentColor: 'red;display:none' }).cards[0].url, '');
});

test('accent changes background, text and badge together with readable light and dark colors', () => {
  assert.notDeepEqual(plain(bannerPalette('#86b85b', false)), plain(bannerPalette('#b483c4', false)));
  for (const color of ['#000000', '#ffffff', '#ffff00', '#0000ff', '#ff00ff', '#86b85b', '#b483c4']) {
    for (const dark of [false, true]) {
      const c = bannerPalette(color, dark);
      assert.ok(bannerContrast(c.text, c.background) >= 4.5, color);
      assert.ok(bannerContrast(c.muted, c.background) >= 4.5, color);
      assert.ok(bannerContrast(c.badgeText, c.badge) >= 4.5, color);
    }
  }
});

test('insertion uses the saved caret position and inserts a paragraph after the complete card row; undo is atomic', () => {
  const e = editorWith([p('앞뒤'), p('마지막')]);
  const at = { anchor: { path: [0, 0], offset: 1 }, focus: { path: [0, 0], offset: 1 } };
  insertBannerRow(e, at, row(2));
  assert.equal(e.children[0].children[0].text, '앞');
  assert.equal(e.children[1].type, 'banner-card-row');
  assert.equal(e.children[1].cards.length, 2);
  assert.equal(e.children[2].type, 'paragraph');
  e.undo(); assert.deepEqual(plain(e.children), [p('앞뒤'), p('마지막')]);
  e.redo(); assert.equal(e.children[1].cards[1].title, '퀘스트');
});

test('settings update, row duplication, nested insertion and deleting the only block preserve valid editable content', () => {
  const e = editorWith([row(2)]);
  updateBannerRow(e, [0], { ...row(1), accentColor: '#56a2b8' });
  assert.equal(e.children[0].columns, 1); assert.equal(e.children[0].accentColor, '#56a2b8');
  manageBannerRow(e, [0], 'duplicate');
  assert.equal(e.children.filter(x => x.type === 'banner-card-row').length, 2);
  e.children[0].cards[0].title = '원본 변경'; assert.equal(e.children[1].cards[0].title, '가이드');
  const nested = editorWith([{ type: 'collapsible', title: '접기', defaultOpen: false, children: [p('설명')] }]);
  insertBannerRow(nested, { anchor: { path: [0, 0, 0], offset: 2 }, focus: { path: [0, 0, 0], offset: 2 } }, row(1));
  assert.equal(nested.children[0].children[1].type, 'banner-card-row');
  const only = editorWith([row(1)]); manageBannerRow(only, [0], 'delete');
  assert.deepEqual(plain(only.children), [p('')]);
});

test('search indexes the card titles, subtitles and badge, excluding palette values and image URLs', () => {
  const value = row(2);
  value.cards[1].badge = '추천 동선';
  const text = buildDocumentSearchSections([value]).map(x => x.plainText).join(' ');
  for (const expected of ['가이드', '퀘스트', '준비물과 이용 방법', '추천 동선']) assert.ok(text.includes(expected), text);
  for (const hidden of ['b483c4', 'icon.png', 'banner.webp']) assert.ok(!text.includes(hidden), hidden);
});

test('single and paired read cards use the same renderer; preview has no active links', () => {
  const single = new JSDOM(renderToStaticMarkup(h(BannerCardRow, { value: row(1) }))).window.document;
  assert.equal(single.querySelectorAll('a').length, 1); assert.ok(single.body.textContent.includes('처음이라면 여기부터!'));
  assert.equal(single.querySelector('[data-columns]').dataset.columns, '1');
  const pair = new JSDOM(renderToStaticMarkup(h(BannerCardRow, { value: row(2) }))).window.document;
  assert.equal(pair.querySelectorAll('a').length, 2); assert.ok(!pair.body.textContent.includes('처음이라면 여기부터!'));
  assert.equal(pair.querySelectorAll('img').length, 4);
  const preview = renderToStaticMarkup(h(BannerCardRow, { value: row(1), clickable: false })); assert.ok(!preview.includes('<a '));
});

let root, container;
async function mount(component) { container = document.createElement('div'); document.body.append(container); root = createRoot(container); await act(async () => root.render(component)); }
async function cleanup() { if (root) { await act(async () => root.unmount()); container.remove(); root = null; } }
const change = async (input, value) => act(async () => Simulate.change(input, { target: { value } }));
const click = async node => act(async () => node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
const labeled = label => [...document.querySelectorAll('label')].find(x => x.firstChild?.textContent?.trim() === label)?.querySelector('input');
after(async () => { await cleanup(); dom.window.close(); });

test('internal card navigation uses document IDs and headings while modifier clicks retain native navigation', async () => {
  await cleanup(); const calls = []; const value = row(1); value.cards[0].url = '/wiki?id=355#heading-start';
  await mount(h(BannerCardRow, { value, onWikiNavigate: href => calls.push(href) }));
  const anchor = container.querySelector('a');
  let preventedByCard;
  container.addEventListener('click', event => { preventedByCard = event.defaultPrevented; event.preventDefault(); }, { once: true });
  await act(async () => anchor.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })));
  assert.deepEqual(calls, []); assert.equal(preventedByCard, false);
  await click(anchor); assert.deepEqual(calls, ['/wiki?id=355#heading-start']);
  await cleanup();
});

test('read document dispatch renders banner rows alongside ordinary content', () => {
  const { renderReadNode } = load('app/wiki/lib/read/WikiReadNodeRenderer.tsx');
  const html = renderToStaticMarkup(h(React.Fragment, null, renderReadNode(row(2), 'cards'), renderReadNode(p('계속되는 본문'), 'paragraph')));
  const page = new JSDOM(html).window.document;
  assert.equal(page.querySelectorAll('[data-banner-card-row] a').length, 2);
  assert.ok(page.body.textContent.includes('계속되는 본문'));
});

test('cancelling edits and reopening preserves the saved card instead of committing preview changes', async () => {
  await cleanup(); const original = row(1); let saved;
  function Harness() {
    const [open, setOpen] = React.useState(true);
    return h(React.Fragment, null, h('button', { onClick: () => setOpen(true), 'data-reopen': true }, '다시 열기'),
      h(Settings, { open, initial: original, editing: true, onClose: () => setOpen(false), onSave: value => { saved = value; } }));
  }
  await mount(h(Harness));
  await change(labeled('제목'), '저장하지 않은 변경');
  await click([...document.querySelectorAll('button')].find(x => x.textContent === '취소'));
  assert.equal(document.querySelector('[role=dialog]'), null); assert.equal(saved, undefined); assert.equal(original.cards[0].title, '가이드');
  await click(document.querySelector('[data-reopen]')); assert.equal(labeled('제목').value, '가이드');
  await cleanup();
});

test('settings keep independent card inputs, preview accent immediately, validate both links and save only on confirmation', async () => {
  await cleanup(); let saved;
  await mount(h(Settings, { open: true, onClose() {}, onSave: v => { saved = v; } }));
  await change(labeled('제목'), '입문 안내'); await change(labeled('부제목'), '처음 시작하기');
  await change(labeled('연결할 문서 또는 링크'), '/wiki?id=355');
  await change(labeled('강조 문구'), '여기부터!');
  await click(document.querySelector('[aria-label="강조색 #b483c4"]'));
  assert.ok(document.querySelector('[data-banner-card-row]').style.cssText.includes('--banner-light-background'));
  assert.equal(saved, undefined);
  await act(async () => Simulate.change(document.querySelectorAll('input[type=radio]')[1]));
  await click([...document.querySelectorAll('button')].find(x => x.textContent === '2번 카드'));
  await change(labeled('제목'), '퀘스트');
  await act(async () => Simulate.submit(document.querySelector('form')));
  assert.match(document.querySelector('[role=alert]').textContent, /2번 카드/); assert.equal(saved, undefined);
  await change(labeled('연결할 문서 또는 링크'), '/wiki?id=271');
  await click([...document.querySelectorAll('button')].find(x => x.textContent === '1번 카드'));
  assert.equal(labeled('제목').value, '입문 안내');
  const mediaButtons = [...document.querySelectorAll('button')].filter(x => x.textContent === '이미지 선택');
  await click(mediaButtons[1]); assert.ok(document.querySelector('[data-media-picker]'));
  await act(async () => mediaSelect('/images/banner.webp', '배너', { mime_type: 'image/webp' }));
  await act(async () => Simulate.submit(document.querySelector('form')));
  assert.equal(saved.columns, 2); assert.equal(saved.cards[0].bannerUrl, '/images/banner.webp'); assert.equal(saved.cards[1].title, '퀘스트');
  assert.equal(saved.cards[0].badge, '여기부터!'); assert.equal(saved.accentColor, '#b483c4');
  await cleanup();
});


test('managed S3 images use CDN URLs in preview and read output without any replacement or variant', async () => {
  const value = row(2);
  for (const c of value.cards) {
    c.iconUrl = 'https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/149/icon.png?v=42';
    c.bannerUrl = 'https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/211/banner.webp';
  }
  const { renderReadNode } = load('app/wiki/lib/read/WikiReadNodeRenderer.tsx');
  for (const output of [h(BannerCardRow, { value, clickable: false }), renderReadNode(value, 'raw-assets')]) {
    const page = new JSDOM(renderToStaticMarkup(output)).window.document;
    assert.equal(page.images.length, 4);
    for (const img of page.images) assert.equal(new URL(img.src).hostname, 'd1y7k8qotewoph.cloudfront.net');
    assert.ok([...page.images].some(img => img.src.endsWith('/icon.png?v=42')));
  }
});

test('editor actions appear only in the right-click menu; settings, moving rows, duplicate and delete keep the correct target', async () => {
  await cleanup();
  const { Slate, Editable, withReact } = require('slate-react');
  const Adapter = load('app/components/editor/render/link/BannerCardEditorAdapter.tsx').default;
  const editor = withHistory(withReact(createEditor()));
  editor.isVoid = node => node.type === 'banner-card-row';
  const value = row(2);
  for (const c of value.cards) {
    c.iconUrl = 'https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/149/icon.png';
    c.bannerUrl = 'https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/211/banner.webp';
  }
  const renderElement = props => props.element.type === 'banner-card-row' ? h(Adapter, { ...props, editor }) : h('p', props.attributes, props.children);
  await mount(h(Slate, { editor, value: [value, p('본문')], onChange() {} }, h(Editable, { renderElement })));
  const block = () => document.querySelector('[data-banner-card-editor]');
  const context = async () => act(async () => Simulate.contextMenu(block(), { clientX: 300, clientY: 150 }));
  const item = text => [...document.querySelectorAll('[role=menuitem]')].find(x => x.textContent === text);
  assert.equal(block().querySelectorAll('button').length, 0);
  assert.equal(document.querySelector('[role=menu]'), null);
  assert.equal(block().querySelectorAll('img').length, 4);
  for (const img of block().querySelectorAll('img')) assert.equal(new URL(img.src).hostname, 'd1y7k8qotewoph.cloudfront.net');
  await context();
  assert.equal(document.querySelector('[role=dialog]'), null);
  assert.equal(document.querySelectorAll('[role=menuitem]').length, 5);
  assert.equal(document.activeElement, item('카드 설정'));
  const originalCards = plain(editor.children[0].cards);
  await click(item('두 카드 위치 바꾸기'));
  assert.deepEqual(plain(editor.children[0].cards), [...originalCards].reverse());
  assert.equal(document.querySelector('[role=menu]'), null);
  await act(async () => editor.undo());
  assert.deepEqual(plain(editor.children[0].cards), originalCards);
  await act(async () => editor.redo());
  const persisted = parseDocumentContent(JSON.stringify(editor.children));
  assert.deepEqual(plain(persisted[0].cards), [...originalCards].reverse());
  await act(async () => editor.undo());
  await context();
  await act(async () => Transforms.insertNodes(editor, p('새 앞 문단'), { at: [0] }));
  await click(item('카드 설정'));
  assert.ok(document.querySelector('[role=dialog]')); assert.equal(document.querySelector('[role=menu]'), null);
  await act(async () => Simulate.contextMenu(labeled('제목')));
  assert.equal(document.querySelector('[role=menu]'), null);
  await change(labeled('제목'), '변경된 카드');
  await act(async () => Simulate.submit(document.querySelector('form')));
  assert.equal(editor.children[1].cards[0].title, '변경된 카드');
  await act(async () => Simulate.keyDown(block(), { key: 'F10', shiftKey: true }));
  assert.ok(document.querySelector('[role=menu]'));
  await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.equal(document.querySelector('[role=menu]'), null); assert.equal(document.activeElement, block());
  await context(); await click(item('복제'));
  assert.equal(editor.children.filter(x => x.type === 'banner-card-row').length, 2);
  await context(); await click(item('아래에 빈 문단 생성'));
  assert.equal(editor.children[2].type, 'paragraph');
  await context(); await click(item('삭제'));
  assert.equal(editor.children.filter(x => x.type === 'banner-card-row').length, 1);
  assert.equal(document.querySelector('[role=menu]'), null);
  await context();
  await act(async () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  assert.equal(document.querySelector('[role=menu]'), null);
  const at = editor.children.findIndex(x => x.type === 'banner-card-row');
  await act(async () => updateBannerRow(editor, [at], row(1)));
  await context();
  assert.equal(item('두 카드 위치 바꾸기'), undefined);
  await cleanup();
});

test('banner and collapsible toolbar buttons show only an icon and retain accessible labels and tooltips', () => {
  const BannerInsert = load('app/components/editor/BannerCardInsertControl.tsx').default;
  const CollapseInsert = load('app/components/editor/CollapsibleInsertControl.tsx').default;
  const page = new JSDOM(renderToStaticMarkup(h(React.Fragment, null,
    h(BannerInsert, { editor: createEditor(), selectionRef: { current: null } }),
    h(CollapseInsert, { editor: createEditor(), selectionRef: { current: null } }),
  ))).window.document;
  for (const button of page.querySelectorAll('button')) {
    assert.equal(button.textContent.trim(), '');
    assert.equal(button.querySelectorAll('svg').length, 1);
    assert.ok(button.getAttribute('aria-label')); assert.ok(button.title);
  }
  assert.equal(page.querySelectorAll('button').length, 2);
});


test('paired cards independently preview, validate, persist and remove accent colors in the shared read renderer', async () => {
  await cleanup(); let saved;
  const original = row(2);
  await mount(h(Settings, { open: true, initial: original, onClose() {}, onSave: value => { saved = value; } }));
  const toggle = () => document.querySelector('input[type=checkbox]');
  const enable = () => act(async () => Simulate.change(toggle(), { target: { checked: true } }));
  const tab = number => [...document.querySelectorAll('button')].find(x => x.textContent === number + '번 카드');
  const previewCards = () => [...document.querySelector('[data-banner-card-row]').querySelectorAll('.card')];
  assert.equal(toggle().checked, false);
  assert.ok(previewCards().every(x => !x.classList.contains('accented')));
  await enable(); await click(document.querySelector('[aria-label="강조색 #b483c4"]'));
  await click(tab(2)); assert.equal(toggle().checked, false);
  await enable();
  await change(document.querySelector('[aria-label="강조색 코드"]'), '#xyz');
  await act(async () => Simulate.submit(document.querySelector('form')));
  assert.match(document.querySelector('[role=alert]').textContent, /2번 카드.*강조색/); assert.equal(saved, undefined);
  await click(document.querySelector('[aria-label="강조색 #56a2b8"]'));
  await click(tab(1));
  assert.equal(document.querySelector('[aria-label="강조색 코드"]').value, '#b483c4');
  assert.notEqual(previewCards()[0].style.getPropertyValue('--banner-light-background'), previewCards()[1].style.getPropertyValue('--banner-light-background'));
  await act(async () => Simulate.submit(document.querySelector('form')));
  assert.equal(saved.cards[0].accentColor, '#b483c4'); assert.equal(saved.cards[1].accentColor, '#56a2b8');
  assert.deepEqual(plain(parseDocumentContent(JSON.stringify([saved]))), plain([saved]));
  const { renderReadNode } = load('app/wiki/lib/read/WikiReadNodeRenderer.tsx');
  const page = new JSDOM(renderToStaticMarkup(renderReadNode(saved, 'colored-pair'))).window.document;
  const cards = [...page.querySelectorAll('a.card')];
  assert.equal(cards.length, 2);
  assert.ok(cards.every(x => x.classList.contains('accented') && !x.classList.contains('featured')));
  assert.notEqual(cards[0].style.getPropertyValue('--banner-dark-background'), cards[1].style.getPropertyValue('--banner-dark-background'));
  await act(async () => Simulate.change(toggle(), { target: { checked: false } }));
  await act(async () => Simulate.submit(document.querySelector('form')));
  assert.equal(saved.cards[0].accentColor, undefined); assert.equal(saved.cards[1].accentColor, '#56a2b8');
  assert.equal(previewCards()[0].classList.contains('accented'), false);
  const malicious = normalizeBannerRow({ ...original, cards: [{ ...original.cards[0], accentColor: 'red;display:none' }, { ...original.cards[1], accentColor: '#abc' }] });
  assert.equal(malicious.cards[0].accentColor, undefined); assert.equal(malicious.cards[1].accentColor, '#aabbcc');
  await cleanup();
});
