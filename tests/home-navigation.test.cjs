const assert = require('node:assert/strict');
const { test, after } = require('node:test');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://wiki.test/', pretendToBeVisual: true });
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent']) global[key] = dom.window[key];
global.IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
const React = require('react');
const { act } = require('react-dom/test-utils');
const { createRoot } = require('react-dom/client');
const { renderToStaticMarkup } = require('react-dom/server');
const h = React.createElement;
const mod = value => ({ __esModule: true, default: value });
const noop = () => null;
const base = { window, document, HTMLElement, Element, Node, CustomEvent: window.CustomEvent, DOMException: window.DOMException,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: fn => setTimeout(fn, 0), fetch: (...args) => fetchMock(...args) };
let fetchMock = async () => { throw new Error('Unexpected network request'); };
let mounted;
async function render(component) {
  if (mounted) await act(async () => mounted.root.unmount());
  document.body.replaceChildren();
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container); mounted = { root, container };
  await act(async () => root.render(component));
  return async value => act(async () => root.render(value));
}
async function click(element) {
  assert.ok(element, 'click target exists');
  await act(async () => element.dispatchEvent(new MouseEvent('click', { bubbles: true })));
}
async function input(element, value) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const link = ({ href, children, prefetch, ...props }) => h('a', { href, ...props }, children);
const navigation = makeLoader()('app/wiki/lib/siteNavigation.ts');
const rows = [[32,355],[87,356],[34,249],[88,357],[89,358],[31,251],[27,271],[38,274],[null,207]]
  .map(([category_id, document_id]) => ({ category_id, document_id }));
const links = navigation.resolveSiteCategoryLinks(rows);

test('home cards preserve the requested order and resolve current representatives using ID-only links', () => {
  assert.deepEqual(Array.from(links, item => item.title), ['가이드','서버 안내','컨텐츠','성장 · 강화','거래 · 상점','아이템','퀘스트','도감','시세표']);
  assert.deepEqual(Array.from(links, item => item.href), ['/wiki?id=355','/wiki?id=356','/wiki?id=249','/wiki?id=357','/wiki?id=358','/wiki?id=251','/wiki?id=271','/wiki?id=207','/wiki?id=274']);
  const moved = navigation.resolveSiteCategoryLinks([{ category_id: '32', document_id: '900' }]);
  assert.equal(moved[0].href, '/wiki?id=900');
  assert.equal(moved[1].documentId, null);
  assert.equal(moved[7].documentId, null, 'missing collection is not redirected to another document');
});

test('home contains nine illustrated cards, side scenery, search and the original community links', () => {
  const images = Object.fromEntries(links.map(item => [item.key, { src: '/' + item.key + '.webp', width: 960, height: 320 }]));
  const homeLoad = makeLoader({
    '@/components/auth/AuthProvider': { useAuth: () => ({ user: null }) },
    '@/components/common/SiteNavigationProvider': { useSiteNavigation: () => links },
    '@/components/common/Header': mod(noop), '@/components/common/SearchBox': mod(() => h('input', { 'aria-label': '문서 검색' })),
    '@/components/wiki/NpcDetailModal': mod(noop),
    './homeImages': { categoryImages: images, sceneryImages: {} },
    'next/link': mod(link), 'next/image': mod(({ src, fill, unoptimized, ...props }) => h('img', { ...props, src: typeof src === 'string' ? src : src.src })),
  }, base);
  const html = renderToStaticMarkup(h(homeLoad('app/components/home/HomePage.tsx').default));
  const page = new JSDOM(html).window.document;
  const cards = [...page.querySelectorAll('[data-home-card="category"]')];
  assert.equal(cards.length, 9);
  assert.deepEqual(cards.map(card => card.querySelector('h3').textContent), Array.from(links, item => item.title));
  assert.ok(cards.every(card => card.querySelector('img[data-category-icon]') && card.querySelector('.cardArt img')));
  assert.deepEqual(cards.map(card => card.querySelector('img[data-category-icon]').dataset.categoryIcon), Array.from(links, item => item.key));
  assert.ok(cards[0].classList.contains('guideCard'));
  assert.ok(cards.slice(1).every(card => !card.classList.contains('guideCard')));
  assert.equal(page.querySelector('.cardArrow'), null);
  assert.equal(page.querySelector('.allDocuments').getAttribute('href'), '/wiki?id=355');
  assert.equal(page.querySelectorAll('[data-home-hero] h1 svg').length, 2);
  assert.equal(page.querySelectorAll('[data-home-hero] h2 svg').length, 2);
  assert.equal(page.querySelectorAll('[data-home-rail]').length, 2);
  assert.ok(page.querySelector('[data-home-atmosphere][aria-hidden="true"] [data-home-particle]'));
  assert.ok(page.querySelector('[data-home-hero] input'));
  for (const href of ['https://discord.gg/rendogkr','https://cafe.naver.com/rendogserver','https://minelist.kr/servers/2113-rendog.kr']) assert.ok(page.querySelector('footer a[href="' + href + '"]'));
  assert.doesNotMatch(html, /최근 수정 문서|인기문서|추천 문서/);
});

test('header shows five representative links and calculator and expands and closes its search with keyboard focus', async () => {
  const headerLoad = makeLoader({
    './HamburgerMenu': mod(noop), './ThemeToggle': mod(noop), './ImageStyleSelector': mod(noop),
    './SearchBox': mod(() => h('input', { 'aria-label': '문서 검색' })),
    './SiteNavigationProvider': { useSiteNavigation: () => links },
    'next/link': mod(link), 'next/image': mod(noop), '@fortawesome/react-fontawesome': { FontAwesomeIcon: noop },
  }, base);
  await render(h(headerLoad('app/components/common/Header.tsx').default, { user: null, currentDocumentId: 249 }));
  assert.deepEqual([...document.querySelectorAll('nav a')].map(el => el.textContent), ['가이드','컨텐츠','아이템','퀘스트','도감','계산기']);
  assert.equal(document.querySelector('[aria-current="page"]').getAttribute('href'), '/wiki?id=249');
  assert.equal(document.querySelector('input'), null);
  await click(document.querySelector('[aria-label="검색 열기"]'));
  assert.equal(document.activeElement, document.querySelector('input'));
  await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  await act(async () => new Promise(resolve => setTimeout(resolve, 15)));
  assert.equal(document.querySelector('input'), null);
  assert.equal(document.activeElement.getAttribute('aria-label'), '검색 열기');
  await click(document.activeElement);
  await act(async () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  assert.equal(document.querySelector('input'), null);
});

test('FAQ keeps searchable questions in its panel and opens answers in a separate focus-managed modal', async () => {
  const requests = [], views = [];
  fetchMock = async (url, options) => {
    requests.push({ url, options });
    if (url === '/api/faq?summary=1') return Response.json({ items: [
      { id: 2, title: '강화는 어디서 하나요?', tags: ['장비'] },
      { id: 1, title: '처음 접속은 어떻게 하나요?', tags: ['시작'] },
    ] });
    if (url === '/api/faq/2') return Response.json({ id: 2, content: '장비 강화 안내입니다.' });
    throw new Error('Unexpected URL: ' + url);
  };
  const faqLoad = makeLoader({ 'next/link': mod(link), 'next/navigation': { usePathname: () => '/' },
    '@/wiki/lib/faqView': { recordFaqView: async (...args) => views.push(args) } }, base);
  await render(h(faqLoad('app/components/common/FloatingFaq.tsx').default));
  assert.equal(requests.length, 0);
  await click(document.querySelector('[aria-controls="floating-faq-panel"]'));
  assert.deepEqual(requests.map(r => r.url), ['/api/faq?summary=1']);
  assert.deepEqual([...document.querySelectorAll('[data-faq-question]')].map(el => el.dataset.faqQuestion).sort(), ['1', '2']);
  assert.equal(document.activeElement, document.querySelector('input'));
  await input(document.querySelector('input'), '장 비');
  assert.equal(document.querySelectorAll('li').length, 1);
  assert.match(document.querySelector('li').textContent, /강화/);
  assert.equal(requests.length, 1, 'typing never searches the database');
  const questionButton = document.querySelector('li button');
  questionButton.focus();
  await click(questionButton);
  const modal = document.querySelector('[aria-modal="true"]');
  assert.ok(modal?.classList.contains('faq-modal'));
  assert.equal(modal.querySelector('.faq-modal-title .faq-qa').textContent, 'Q');
  assert.equal(modal.querySelector('.qa-line .faq-qa').textContent, 'A');
  assert.match(modal.textContent, /강화는 어디서 하나요/);
  assert.match(modal.querySelector('[data-faq-detail="2"]').textContent, /장비 강화 안내입니다/);
  assert.equal(document.querySelector('[id^="quick-faq-answer-"]'), null);
  assert.ok(document.getElementById('floating-faq-panel'), 'question list stays mounted behind the answer');
  assert.deepEqual(views, [[2, 'home']]);
  await act(async () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.equal(document.querySelector('[aria-modal="true"]'), null);
  assert.ok(document.getElementById('floating-faq-panel'), 'Escape closes only the answer modal');
  assert.equal(document.querySelector('input').value, '장 비');
  assert.equal(document.activeElement?.getAttribute('data-faq-question'), '2');
  await click(questionButton);
  assert.equal(requests.length, 2, 'opening the same answer reuses its cache');
  await click(document.querySelector('[aria-modal="true"] [aria-label="질문 상세 닫기"]'));
  assert.equal(document.querySelector('footer a').getAttribute('href'), '/wiki?id=71');
  await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  assert.equal(document.querySelector('[role="dialog"]'), null);
  await click(document.querySelector('[aria-controls="floating-faq-panel"]'));
  assert.equal(requests.length, 2, 'reopening reuses searchable metadata');
});

test('floating FAQ samples all questions, reshuffles cached results on reopening and still searches the full list', async () => {
  let requests = 0, random = 0;
  fetchMock = async url => {
    assert.equal(url, '/api/faq?summary=1'); requests++;
    return Response.json({ items: Array.from({ length: 15 }, (_, i) => ({ id: i + 1, title: `질문 ${i + 1}번`, tags: [] })) });
  };
  const faqLoad = makeLoader({ 'next/link': mod(link), 'next/navigation': { usePathname: () => '/' } },
    { ...base, Math: Object.assign(Object.create(Math), { random: () => random }) });
  await render(h(faqLoad('app/components/common/FloatingFaq.tsx').default));
  const ids = () => [...document.querySelectorAll('[data-faq-question]')].map(el => el.dataset.faqQuestion);
  await click(document.querySelector('[aria-controls="floating-faq-panel"]'));
  assert.match(document.querySelector('[aria-controls="floating-faq-panel"]').textContent, /자주 묻는 질문/);
  const first = ids();
  assert.equal(first.length, 6); assert.equal(new Set(first).size, 6);
  await click(document.querySelector('[aria-label="자주 묻는 질문 닫기"]'));
  random = 0.7;
  await click(document.querySelector('[aria-controls="floating-faq-panel"]'));
  assert.notDeepEqual(ids(), first);
  assert.ok(ids().some(id => Number(id) > 6), 'questions beyond the first six can be featured');
  assert.equal(requests, 1, 'reshuffling does not fetch the database again');
  await input(document.querySelector('input'), '15번');
  assert.deepEqual(ids(), ['15']);
});

test('closing an FAQ answer cancels its request without closing the list; management shows no launcher', async () => {
  let signal, pathname = '/wiki';
  fetchMock = async (url, options = {}) => {
    if (url.includes('summary')) return Response.json({ items: [{ id: 3, title: '조회 중인 질문', tags: [] }] });
    signal = options.signal;
    return new Promise(() => {});
  };
  const faqLoad = makeLoader({ 'next/link': mod(link), 'next/navigation': { usePathname: () => pathname },
    '@/wiki/lib/faqView': { recordFaqView: async () => {} } }, base);
  const Faq = faqLoad('app/components/common/FloatingFaq.tsx').default;
  const rerender = await render(h(Faq));
  await click(document.querySelector('[aria-controls="floating-faq-panel"]'));
  await click(document.querySelector('li button'));
  assert.equal(signal.aborted, false);
  await click(document.querySelector('[aria-modal="true"] [aria-label="질문 상세 닫기"]'));
  assert.equal(signal.aborted, true);
  assert.ok(document.getElementById('floating-faq-panel'));
  await click(document.querySelector('[aria-label="자주 묻는 질문 닫기"]'));
  pathname = '/manage'; await rerender(h(Faq));
  assert.equal(document.querySelector('button'), null);
});

test('FAQ page, search results and floating questions render the exact same Q/A template', async () => {
  const item = { id: 2, title: '장비 강화는 어디서 하나요?', content: '마을의 강화 안내를 확인하세요.\n재료를 먼저 준비하세요.', tags: ['장비'], uploader: '관리자' };
  const views = [];
  fetchMock = async url => {
    if (url.startsWith('/api/faq?')) return Response.json({ items: [item], total: 1 });
    if (url === '/api/faq/2') return Response.json(item);
    if (url.startsWith('/api/search')) return Response.json([]);
    throw new Error('Unexpected URL: ' + url);
  };
  const sharedLoad = makeLoader({
    'next/link': mod(link), 'next/navigation': { usePathname: () => '/', useRouter: () => ({ push() {} }) },
    '@/components/auth/AuthProvider': { useAuth: () => ({ canWrite: false, isAdmin: false }) },
    '@/components/wiki/FaqUpsertModal': mod(noop), '@/components/common/ManagedImage': mod(noop),
    '@lib/cdn': { toProxyUrl: value => value },
    '@/wiki/lib/faqView': { recordFaqView: async (...args) => views.push(args) },
    '@/wiki/lib/searchPopularity': { createSearchSessionId: () => 'test-search', recordCommittedSearch: async () => {}, SEARCH_QUERY_REQUEST_EVENT: 'test-search-query' },
  }, base);
  const FaqList = sharedLoad('app/components/wiki/FaqList.tsx').default;
  await render(h(FaqList, { user: null }));
  const pageQuestion = document.querySelector('.faq-title');
  pageQuestion.focus(); await click(pageQuestion);
  const pageModal = document.querySelector('.faq-modal');
  assert.ok(pageModal);
  const expected = pageModal.innerHTML;
  assert.equal(pageModal.getAttribute('aria-label'), item.title);
  assert.equal(pageModal.querySelector('.qa-text').textContent, item.content);
  await click(pageModal.querySelector('.faq-modal-close'));
  assert.equal(document.activeElement?.className, 'faq-title');

  const SearchBox = sharedLoad('app/components/common/SearchBox.tsx').default;
  await render(h(SearchBox));
  const searchInput = document.querySelector('input');
  searchInput.focus(); await input(searchInput, '장비 강화');
  // The FAQ request has two successive debounce timers. Wait for the actual result.
  for (let i = 0; i < 50 && !document.querySelector('.search-faq-item'); i++) {
    await act(async () => new Promise(resolve => setTimeout(resolve, 40)));
  }
  await click(document.querySelector('.search-faq-item'));
  assert.equal(document.querySelector('.faq-modal')?.innerHTML, expected);
  assert.equal(document.querySelector('.search-faq-modal'), null);
  await act(async () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.equal(document.querySelector('.faq-modal'), null);
  assert.ok(document.querySelector('.search-faq-item'), 'search results remain available after dismissing the answer');
  assert.equal(document.querySelector('input').value, '장비 강화');

  const FloatingFaq = sharedLoad('app/components/common/FloatingFaq.tsx').default;
  await render(h(FloatingFaq));
  await click(document.querySelector('[aria-controls="floating-faq-panel"]'));
  await click(document.querySelector('[data-faq-question="2"]'));
  assert.equal(document.querySelector('.faq-modal')?.innerHTML, expected);
  assert.deepEqual(views, [[2, 'list'], [2, 'search'], [2, 'home']]);
});

test('FAQ summary API selects searchable metadata and shares FAQ invalidation tags', async () => {
  let query, cacheOptions;
  const api = makeLoader({
    '@/wiki/lib/db': {
      sql: async strings => { query = strings.join(''); return [{ id: 1, title: '질문', tags: ['시작'], content: '본문은 전송하지 않음' }]; },
      runDbRead: (_name, fn) => fn(), isTransientDbError: () => false,
    },
    '@/wiki/lib/cache': { cached: async (_key, options, fn) => { cacheOptions = options; return fn(); }, cacheKey: (...keys) => keys.join(':'), invalidate() {} },
    '@/app/wiki/lib/requireRole': { requireRole: async () => null },
  })('app/api/faq/route.ts');
  const response = await api.GET({ nextUrl: new URL('https://wiki.test/api/faq?summary=1') });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { items: [{ id: 1, title: '질문', tags: ['시작'] }] });
  assert.match(query, /SELECT id, title, tags FROM faq_questions/);
  assert.doesNotMatch(query, /content/);
  assert.ok(cacheOptions.tags.includes('faq:list'));
});

after(async () => { if (mounted) await act(async () => mounted.root.unmount()); dom.window.close(); });
