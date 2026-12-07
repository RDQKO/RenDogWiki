const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const { makeLoader } = require('./helpers/load-ts.cjs');

test('public manifest API shares cached reads, invalidates after writes and returns 503 on cache misses that fail', async () => {
  let calls = 0, cached, valid = false, generation = 0, fail = false, current = 'new.png', options;
  const load = makeLoader({
    './db': { runDbRead: (_label, fn) => fn(), sql: async () => {
      calls++; await new Promise(resolve => setTimeout(resolve, 5));
      if (fail) throw new Error('registry unavailable');
      return [{ s3_key: 'images/old.png', base_key: 'images/base.png', url: current, style: null, variant_url: null }];
    } },
    'next/cache': {
      unstable_cache: (fn, _key, config) => { options = config; return async () => {
        if (valid) return cached;
        const before = generation, value = await fn();
        if (before === generation) { cached = value; valid = true; }
        return value;
      }; },
      revalidateTag: () => { valid = false; generation++; },
    },
  }, { console: { ...console, error() {} } });
  const api = load('app/api/image/replacements/route.ts');
  const store = load('app/wiki/lib/imageReplacementStore.ts');
  const responses = await Promise.all(Array.from({ length: 30 }, () => api.GET()));
  assert.equal(calls, 1);
  for (const r of responses) { assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-store'); }
  for (let i = 0; i < 10; i++) await api.GET();
  assert.equal(calls, 1); assert.equal(options.revalidate, 60);
  current = 'replacement.png'; store.invalidateImageAliases();
  assert.equal((await (await api.GET()).json()).aliases['images/old.png'], current); assert.equal(calls, 2);
  fail = true; store.invalidateImageAliases();
  assert.equal((await api.GET()).status, 503);
  assert.deepEqual(JSON.parse(JSON.stringify(await store.getImageManifest())), { aliases: {}, variants: {} });
  fail = false;
  assert.equal((await api.GET()).status, 200, 'failed results must not become a successful empty cached registry');
});

test('separated aliases and styles preserve legacy mappings and reduce SQL result bytes', async t => {
  const db = await PGlite.create(); t.after(() => db.close());
  await db.exec(`CREATE TABLE images(id int, s3_key text, url text);
    CREATE TABLE image_versions(image_id int, s3_key text);
    CREATE TABLE image_variants(image_id int, s3_key text, style text, url text);
    INSERT INTO images VALUES(1,'images/base.png','https://cdn.test/images/base.png'),(2,'images/unused.png','https://cdn.test/images/unused.png');
    INSERT INTO image_versions SELECT 1,'images/history-'||n||'.png' FROM generate_series(1,100) n;
    INSERT INTO image_versions VALUES(1,'images/base.png');
    INSERT INTO image_variants VALUES(1,'images/vanilla.png','vanilla','https://cdn.test/images/vanilla.png'),(1,'images/3d.png','3d','https://cdn.test/images/3d.png');`);
  const old = (await db.query(`WITH sources AS (SELECT image_id,s3_key FROM image_versions UNION SELECT image_id,s3_key FROM image_variants)
    SELECT source.s3_key,image.url,image.s3_key AS base_key,variant.style,variant.url AS variant_url
    FROM sources source JOIN images image ON image.id=source.image_id LEFT JOIN image_variants variant ON variant.image_id=image.id`)).rows;
  let optimized;
  const load = makeLoader({ './db': { runDbRead: (_label, fn) => fn(), sql: async strings => {
    optimized = (await db.query(strings.join(''))).rows; return optimized;
  } }, 'next/cache': { unstable_cache: fn => fn, revalidateTag() {} } });
  const value = await load('app/wiki/lib/imageReplacementStore.ts').readImageManifest();
  const expected = { aliases: {}, variants: {} };
  for (const row of old) {
    if (row.s3_key !== row.base_key) expected.aliases[row.s3_key] = row.url;
    if (row.style) (expected.variants[row.base_key] ??= {})[row.style] = row.variant_url;
  }
  assert.deepEqual(JSON.parse(JSON.stringify(value)), expected);
  const bytes = rows => rows.reduce((total, row) => total + Object.values(row).reduce((sum, v) => sum + (typeof v === 'string' ? Buffer.byteLength(v) : 0), 0), 0);
  assert.ok(bytes(optimized) < bytes(old));
  t.diagnostic(JSON.stringify({ previousRows: old.length, optimizedRows: optimized.length, previousStringBytes: bytes(old), optimizedStringBytes: bytes(optimized) }));
});
