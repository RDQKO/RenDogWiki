const assert = require('node:assert/strict');
const { test } = require('node:test');
const { PGlite } = require('@electric-sql/pglite');
const { makeLoader } = require('./helpers/load-ts.cjs');

test('popular FAQ metadata ranks actual totals, keeps unviewed questions and isolates its cache', async () => {
  const db = new PGlite();
  const cache = new Map(), optionsByKey = new Map();
  try {
    await db.exec(`
      CREATE TABLE faq_questions (id int PRIMARY KEY, title text, tags text[]);
      CREATE TABLE faq_stats_total (faq_id int PRIMARY KEY, views bigint);
      INSERT INTO faq_questions VALUES
        (1, '아직 조회 안 된 질문', ARRAY['시작']),
        (2, '조회가 적은 질문', ARRAY['장비']),
        (3, '인기 질문', ARRAY['시작']),
        (4, '조회수가 같은 질문', ARRAY['거래']),
        (5, '조회수 집계가 비어 있는 질문', ARRAY['기타']);
      INSERT INTO faq_stats_total VALUES (2, 5), (3, 90), (4, 90), (5, NULL);
    `);
    const api = makeLoader({
      '@/wiki/lib/db': {
        sql: async (strings, ...values) => {
          const query = strings.reduce((text, part, index) => text + (index ? '$' + index : '') + part, '');
          return (await db.query(query, values)).rows;
        },
        runDbRead: (_name, fn) => fn(), isTransientDbError: () => false,
      },
      '@/wiki/lib/cache': {
        cached: async (key, options, fn) => {
          optionsByKey.set(key, options);
          if (!cache.has(key)) cache.set(key, await fn());
          return cache.get(key);
        },
        cacheKey: (...keys) => keys.join(':'), invalidate() {},
      },
      '@/app/wiki/lib/requireRole': { requireRole: async () => null },
    })('app/api/faq/route.ts');
    const request = query => ({ nextUrl: new URL('https://wiki.test/api/faq?' + query) });
    const normal = await (await api.GET(request('summary=1'))).json();
    const popular = await (await api.GET(request('summary=1&sort=views'))).json();
    const normalAgain = await (await api.GET(request('summary=1'))).json();
    assert.deepEqual(normal.items.map(q => q.id), [1, 2, 3, 4, 5]);
    assert.deepEqual(popular.items.map(q => q.id), [3, 4, 2, 1, 5]);
    assert.deepEqual(normalAgain, normal, 'popularity order does not replace the default summary cache');
    assert.ok(popular.items.every(q => Object.keys(q).sort().join(',') === 'id,tags,title'), 'answers and counters are not downloaded');
    assert.equal(cache.size, 2);
    const popularOptions = optionsByKey.get('faq:summary:views:v1');
    assert.equal(popularOptions.ttlSec, 60);
    assert.ok(popularOptions.tags.includes('faq:list') && popularOptions.tags.includes('home:faq'));
  } finally {
    await db.close();
  }
});
