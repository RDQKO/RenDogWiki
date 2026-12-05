const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makeLoader } = require('./helpers/load-ts.cjs');
const globals = { window: { location: new URL('https://wiki.test/wiki?id=74') } };
const fixture = [
  { id: 144, title: '슬라임 빌리지', path: '33' },
  { id: 173, title: '슬라임 빌리지', path: '54' },
  { id: 342, title: '미니보스', path: '82' },
  { id: 184, title: '명령어', path: '87' },
];

test('public document addresses contain only the ID and preserve encoded heading targets', () => {
  const load = makeLoader({}, globals);
  const links = load('app/wiki/lib/wikiDocumentLinks.ts');
  const { normalizeToAppHref } = load('app/components/wiki-render/link/linkUtils.ts');
  assert.equal(links.createWikiDocumentHref(342), '/wiki?id=342');
  assert.equal(normalizeToAppHref('https://ren-dog-wiki.vercel.app/wiki?id=342&path=999&title=old&mode=RPG#heading-%EA%B3%B5%EB%9E%B5--0'), '/wiki?id=342#heading-%EA%B3%B5%EB%9E%B5--0');
  assert.equal(normalizeToAppHref('#heading-공략--0'), '#heading-공략--0');
  assert.equal(normalizeToAppHref('https://external.test/wiki?id=342&title=Other&mode=X'), 'https://external.test/wiki?id=342&title=Other&mode=X');
  assert.equal(normalizeToAppHref('/wiki/write?path=82&main=1'), '/wiki/write?path=82&main=1');
  for (const id of [0, -1, 1.5, NaN, Infinity, 'invalid']) assert.equal(links.createWikiDocumentHref(id), '/wiki');
});

test('legacy addresses resolve by exact parent and title, including the verified pre-move parent', () => {
  const load = makeLoader({}, globals);
  const links = load('app/wiki/lib/wikiDocumentLinks.ts');
  const { normalizeToAppHref } = load('app/components/wiki-render/link/linkUtils.ts');
  links.rememberWikiDocuments(fixture, true);
  assert.equal(normalizeToAppHref('/wiki?path=33&title=슬라임_빌리지&mode=RPG'), '/wiki?id=144');
  assert.equal(normalizeToAppHref('/wiki?path=54&title=슬라임_빌리지'), '/wiki?id=173');
  assert.equal(normalizeToAppHref('/wiki?path=34&title=미니보스#heading-pattern'), '/wiki?id=342#heading-pattern');
  assert.equal(normalizeToAppHref('/wiki?path=47&title=명령어'), '/wiki?id=184');
  assert.equal(links.resolveWikiDocumentId(new URL('https://wiki.test/wiki?path=999&title=슬라임_빌리지')), null);
  assert.equal(links.resolveWikiDocumentId(new URL('https://wiki.test/wiki?id=173&path=33&title=슬라임_빌리지')), 173);
  links.rememberWikiDocuments([{ id: 900, path: '34', title: '미니보스' }]);
  assert.equal(normalizeToAppHref('/wiki?path=34&title=미니보스'), '/wiki?id=900');
});

test('legacy links update from already-loaded metadata without a network request', () => {
  let fetches = 0;
  const load = makeLoader({}, { ...globals, fetch() { fetches++; throw Error('unexpected network'); } });
  const links = load('app/wiki/lib/wikiDocumentLinks.ts');
  const { normalizeToAppHref } = load('app/components/wiki-render/link/linkUtils.ts');
  let updates = 0;
  const unsubscribe = links.subscribeToWikiDocuments(() => updates++);
  links.rememberWikiDocuments(fixture, true);
  links.rememberWikiDocuments(fixture);
  assert.equal(updates, 1);
  assert.equal(normalizeToAppHref('/wiki?path=54&title=슬라임_빌리지'), '/wiki?id=173');
  assert.equal(fetches, 0);
  unsubscribe();
});

test('previews share one ID cache and in-flight read while retaining each heading', async () => {
  const requests = [];
  const load = makeLoader({}, { ...globals, fetch: async url => {
    requests.push(url);
    await new Promise(resolve => setTimeout(resolve, 5));
    return Response.json({ id: 342, title: '미니보스', path: '82', icon: '👹', tags: ['공략'], content: [] });
  } });
  const { getWikiDocDetailByHref } = load('app/components/wiki-render/link/wikiDocDetailService.ts');
  const results = await Promise.all([
    getWikiDocDetailByHref('/wiki?id=342#heading-first'),
    getWikiDocDetailByHref('/wiki?id=342&path=34&title=old&mode=RPG#heading-second'),
    getWikiDocDetailByHref('/wiki?path=34&title=미니보스'),
  ]);
  assert.deepEqual(requests, ['/api/documents?id=342']);
  assert.equal(results[0].parsed.hash, 'heading-first');
  assert.equal(results[1].parsed.hash, 'heading-second');
  for (const result of results) {
    assert.equal(result.detail.title, '미니보스');
    assert.equal(result.detail.path, '82');
    assert.equal(result.detail.icon, '👹');
  }
  await getWikiDocDetailByHref('/wiki?id=342&path=82&title=미니보스&mode=마인팜');
  assert.equal(requests.length, 1);
});

test('card creation normalizes target URLs and keeps custom labels', () => {
  const load = makeLoader({}, globals);
  load('app/wiki/lib/wikiDocumentLinks.ts').rememberWikiDocuments(fixture, true);
  const { buildLinkBlock } = load('app/components/editor/helpers/insertLink.ts');
  const card = buildLinkBlock('https://ren-dog-wiki.vercel.app/wiki?id=342&path=34&title=미니보스&mode=RPG', 'large');
  assert.equal(card.url, '/wiki?id=342');
  assert.equal(card.wikiTitle, '미니보스');
  const custom = buildLinkBlock('/wiki?id=342', 'small', { isWiki: true, wikiTitle: '내가 적은 공략 제목' });
  assert.equal(custom.wikiTitle, '내가 적은 공략 제목');
  assert.equal(custom.url, '/wiki?id=342');
});

test('saved favorites use their stored document IDs after parent or title changes', () => {
  const load = makeLoader({}, globals);
  const { sanitizeDocFavorites } = load('app/wiki/lib/docFavorites.ts');
  const saved = sanitizeDocFavorites([{ id: 342, title: '내가 정한 이름', href: '/wiki?path=34&title=미니보스&mode=RPG#heading-saved', addedAt: 1 }]);
  assert.equal(saved[0].href, '/wiki?id=342#heading-saved');
  assert.equal(saved[0].title, '내가 정한 이름');
});

test('the legacy API falls back to a verified ID and explicit IDs skip path/title lookup', async () => {
  const reads = [], cachedIds = [];
  let currentMatch = [];
  const sql = async (strings, ...values) => { reads.push(values); return currentMatch; };
  const db = { sql, withTx() {}, runDbRead: (_name, fn) => fn(), isTransientDbError: () => false };
  const load = makeLoader({
    '@/wiki/lib/db': db,
    '@wiki/lib/activity': { logActivity() {}, resolveCategoryName() {} },
    '@/app/wiki/lib/requireRole': { requireRole() {} },
    '@/wiki/lib/documentCache': { getCachedDocumentById: async id => { cachedIds.push(id); return { id, title: '명령어', path: '87', content: [] }; } },
  });
  const { NextRequest } = require('next/server');
  const get = load('app/api/documents/route.ts').GET;
  const old = await get(new NextRequest('https://wiki.test/api/documents?path=47&title=명령어'));
  assert.equal(old.status, 200);
  assert.equal((await old.json()).id, 184);
  assert.equal(reads.length, 1);
  const direct = await get(new NextRequest('https://wiki.test/api/documents?id=342&path=47&title=invalid'));
  assert.equal((await direct.json()).id, 342);
  assert.equal(reads.length, 1);
  currentMatch = [{ id: 901 }];
  assert.equal((await (await get(new NextRequest('https://wiki.test/api/documents?path=47&title=명령어'))).json()).id, 901);
  assert.deepEqual(cachedIds, [184, 342, 901]);
});
