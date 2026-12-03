const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');

function setup(t) {
  const dom = new JSDOM('', { url: 'https://wiki.test/manage/image' });
  t.after(() => dom.window.close());
  let now = 0, handler = async url => Response.json({ url });
  const requests = [];
  class Clock extends Date { static now() { return now; } }
  const api = makeLoader({}, { window: dom.window, Date: Clock, fetch: async (...args) => {
    requests.push(args); return handler(...args);
  } })('app/wiki/lib/mediaListCache.ts');
  return { api, requests, window: dom.window, advance: ms => { now += ms; }, handle: fn => { handler = fn; } };
}

test('media lists reuse canonical keys and provide independently consumable JSON responses', async t => {
  const { api, requests } = setup(t);
  const a = await api.fetchMediaList('/api/image/search?q=clip&limit=200&ts=1');
  const b = await api.fetchMediaList('/api/image/search?limit=200&q=clip&ts=2');
  assert.deepEqual(await a.json(), await b.json());
  assert.equal(requests.length, 1);
  assert.equal(requests[0][1].cache, 'no-store', 'API responses remain private; reuse is in browser memory');
  for (const url of ['/api/image/inventory?folder=1&offset=0', '/api/image/inventory?folder=1&offset=60', '/api/image/inventory?folder=1&type=video']) {
    await api.fetchMediaList(url); await api.fetchMediaList(url);
  }
  assert.equal(requests.length, 4, 'pagination and filters have separate cache keys');
  await assert.rejects(api.fetchMediaList('https://other.test/api/image/search?q=clip'), /Unsupported/);
  await assert.rejects(api.fetchMediaList('/clip.mp4'), /Unsupported/);
});

test('TTL, manual refresh, focus, other tabs and auth changes invalidate list reuse', async t => {
  const { api, requests, window, advance } = setup(t);
  const url = '/api/image/folder/list';
  await api.fetchMediaList(url); await api.fetchMediaList(url);
  assert.equal(requests.length, 1);
  advance(api.MEDIA_LIST_CACHE_TTL_MS + 1);
  await api.fetchMediaList(url); assert.equal(requests.length, 2);
  await api.fetchMediaList(url, { force: true }); assert.equal(requests.length, 3);
  for (const event of [new window.Event('focus'), new window.StorageEvent('storage', { key: api.MEDIA_LIST_CHANGE_KEY }), new window.Event('rdwiki-auth-changed')]) {
    const before = requests.length;
    window.dispatchEvent(event);
    await api.fetchMediaList(url);
    assert.equal(requests.length, before + 1);
  }
  window.dispatchEvent(new window.StorageEvent('storage', { key: 'unrelated-preference' }));
  const before = requests.length;
  await api.fetchMediaList(url); assert.equal(requests.length, before);
});

test('successful edits invalidate all folders, searches and inventory; rejected edits keep valid data', async t => {
  const { api, requests, window, handle } = setup(t);
  const urls = ['/api/image/folder/list', '/api/image/view?folder_id=1', '/api/image/search?q=clip', '/api/image/inventory?folder=1'];
  for (const url of urls) await api.fetchMediaList(url);
  handle(async () => Response.json({ error: 'conflict' }, { status: 409 }));
  await api.fetchMediaMutation('/api/image/rename', { method: 'PATCH' });
  for (const url of urls) assert.equal((await api.fetchMediaList(url)).ok, true);
  assert.equal(requests.length, 5);
  handle(async () => Response.json({ success: true }));
  await api.fetchMediaMutation('/api/image/rename', { method: 'PATCH' });
  for (const url of urls) await api.fetchMediaList(url);
  assert.equal(requests.length, 10);
  assert.ok(window.localStorage.getItem(api.MEDIA_LIST_CHANGE_KEY), 'only an invalidation marker is broadcast to other tabs');
  api.mediaListsChanged(); // upload and replacement completion use this same path
  await api.fetchMediaList(urls[0]); assert.equal(requests.length, 11);
});

test('errors, malformed JSON and oversized bodies are not retained, and retention has an entry limit', async t => {
  const { api, requests, handle } = setup(t);
  for (const response of [() => Response.json({ error: 'unavailable' }, { status: 503 }), () => new Response('invalid JSON'), () => Response.json('x'.repeat(2 * 1024 * 1024))]) {
    api.clearMediaListCache(); handle(async () => response());
    const before = requests.length;
    await api.fetchMediaList('/api/image/folder/list'); await api.fetchMediaList('/api/image/folder/list');
    assert.equal(requests.length, before + 2);
  }
  handle(async () => Response.json([]));
  for (let i = 0; i < 70; i++) await api.fetchMediaList(`/api/image/view?folder_id=${i}`);
  const before = requests.length;
  await api.fetchMediaList('/api/image/view?folder_id=0');
  assert.equal(requests.length, before + 1, 'old entries are evicted');
});

test('aborted and invalidated in-flight reads cannot repopulate a cleared cache', async t => {
  const { api, requests, handle } = setup(t);
  const url = '/api/image/view?folder_id=1';
  const controller = new AbortController(); controller.abort();
  await assert.rejects(api.fetchMediaList(url, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(requests.length, 0);
  let release;
  handle(() => new Promise(resolve => { release = resolve; }));
  const old = api.fetchMediaList(url);
  api.mediaListsChanged();
  release(Response.json(['old'])); await old;
  handle(async () => Response.json(['new']));
  assert.deepEqual(await (await api.fetchMediaList(url)).json(), ['new']);
  assert.equal(requests.length, 2);
  const next = new AbortController(); api.clearMediaListCache();
  handle(() => new Promise(resolve => { release = resolve; }));
  const interrupted = api.fetchMediaList(url, { signal: next.signal });
  next.abort(); release(Response.json(['aborted'])); await interrupted;
  handle(async () => Response.json(['latest']));
  assert.deepEqual(await (await api.fetchMediaList(url)).json(), ['latest']);
});
