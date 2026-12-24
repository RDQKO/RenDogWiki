const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const { pg_trgm } = require('@electric-sql/pglite/contrib/pg_trgm');
const { PGLiteSocketServer } = require('@electric-sql/pglite-socket');
const postgres = require('postgres');
const { NextRequest } = require('next/server');
const { makeLoader } = require('./helpers/load-ts.cjs');
const { createHash } = require('node:crypto');
const { gzipSync } = require('node:zlib');

test('review originals are public until release, while editing and admin comparison read current content', async t => {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  await db.exec(fs.readFileSync('tests/fixtures/wiki.sql', 'utf8'));
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA rdwiki_publish;
    CREATE TABLE rdwiki_publish.control AS SELECT true AS singleton, true AS wiki_enabled, 'production' AS target, 'fixture' AS bucket;
    INSERT INTO documents(id,title,path) VALUES(73,'테스트','1'),(74,'유지','1');`);
  await db.exec(fs.readFileSync('docs/review/publication/20261225_review.sql', 'utf8'));
  const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0 });
  await server.start();
  const sql = postgres({ host:'127.0.0.1', port:server.server.address().port, database:'postgres',
    username:'postgres', password:'postgres', prepare:false, max:1, onnotice() {} });
  t.after(async () => { await sql.end(); await server.stop(); await db.close(); });
  const body = text => JSON.stringify([{ type:'paragraph', children:[{ text }] }]);
  const before = body('이전내용'), after = body('새로운설명'), bytes = gzipSync(before);
  const hash = value => createHash('sha256').update(value).digest('hex');
  await sql`INSERT INTO document_contents(document_id,content) VALUES(73,${after}),(74,${body('독립문서')})`;
  await sql`INSERT INTO rdwiki_publish.review_20261225 VALUES(73,0,${bytes},${hash(before)})`;
  await sql`INSERT INTO rdwiki_publish.review_control_20261225(enabled,archive_sha,published_at) VALUES(true,${hash(bytes)},now())`;
  let role = null, offline = false;
  const gate = { requireRole: async roles => roles.includes(role) ? {ok:true} : {ok:false,status:role?403:401} };
  const load = makeLoader({
    'next/cache': { unstable_cache: f => f, revalidateTag() {} },
    '@/wiki/lib/db': { sql, runDbRead: (_,fn) => fn(), isTransientDbError: () => false },
    '@/app/wiki/lib/requireRole': gate, '@/wiki/lib/requireRole':gate, '@wiki/lib/activity': {},
    './publicationConfig': { serving: () => ({channel:'production',bucket:'fixture'}) },
    '@/wiki/lib/publicationConfig': { serving: () => ({channel:'production',bucket:'fixture'}) },
    './publicationReader': { publishedValue: (_,id,fn) => fn() },
    './publicationStorage': { getReviewMember: async () => { if (offline) throw Error(); return bytes; } },
  });
  const read = load('app/api/documents/route.ts').GET, manage = load('app/api/manage/document-review/route.ts');
  const search = load('app/api/search/route.ts').GET;
  const req = query => new NextRequest('https://wiki.test/api/documents?'+query);
  const results = async word => (await search(req('query='+word))).json();
  const text = async response => JSON.stringify((await (await response).json()).content);
  assert.equal(await text(read(req('id=73'))),before);
  assert.equal(await text(read(req('path=1&title=테스트&ts=1'))),before);
  assert.equal((await read(req('id=73&fresh=1'))).status,401);
  assert.equal((await manage.GET(req('id=73&version=after'))).status,401);
  assert.equal((await results('이전내용'))[0].id,73);
  assert.equal((await results('이전'))[0].id,73);
  assert.equal((await results('새로운설명')).length,0);
  assert.equal((await results('독립문서'))[0].id,74);
  offline = true;
  assert.equal(await text(read(req('id=73'))),before);
  role='writer';
  assert.equal(await text(read(req('id=73&fresh=1'))),after);
  assert.equal((await manage.GET(req('id=73&version=after'))).status,403);
  role='admin';
  assert.equal(await text(read(req('id=73'))),before);
  assert.equal(await text(manage.GET(req('id=73&version=after'))),after);
  const updated = body('다시저장');
  await sql`UPDATE document_contents SET content=${updated} WHERE document_id=73`;
  assert.equal(await text(manage.GET(req('id=73&version=after'))),updated);
  assert.equal(await text(read(req('id=73'))),before);
  const response = await manage.POST(new NextRequest('https://wiki.test/api/manage/document-review',{
    method:'POST',headers:{'content-type':'application/json',origin:'https://wiki.test'},body:'{"enabled":false}'}));
  assert.equal(response.status,200);
  role=null;
  assert.equal(await text(read(req('id=73'))),updated);
  assert.equal((await results('다시저장'))[0].id,73);
});
