const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const { pg_trgm } = require('@electric-sql/pglite/contrib/pg_trgm');
const { PGLiteSocketServer } = require('@electric-sql/pglite-socket');
const postgres = require('postgres');
const { NextRequest } = require('next/server');
const { makeLoader } = require('./helpers/load-ts.cjs');
const dir = 'docs/review/publication/';
const migration = fs.readFileSync(dir + fs.readdirSync(dir).find(f => f.endsWith('_queue.sql')), 'utf8');
const media = 'https://d1y7k8qotewoph.cloudfront.net/';
const json = value => JSON.parse(JSON.stringify(value));
const env = () => ({
  WIKI_SNAPSHOT_REGION: 'test', WIKI_SNAPSHOT_ACCESS_KEY_ID: 'fixture', WIKI_SNAPSHOT_SECRET_ACCESS_KEY: 'fixture',
  VERCEL_ENV: 'preview', WIKI_SNAPSHOT_TARGET: 'preview', WIKI_SNAPSHOT_SCOPE: 'wiki',
  WIKI_SNAPSHOT_MODE: 'serve', WIKI_SNAPSHOT_BUCKET: 'isolated-snapshot-test', S3_BUCKET_NAME: 'rdwiki',
});

test('snapshots stay off across mismatched environments and media buckets', () => {
  const settings = env();
  const { publicationTarget, serving } = makeLoader({}, { process: { env: settings } })('app/wiki/lib/publicationConfig.ts');
  assert.ok(serving('document'));
  settings.WIKI_SNAPSHOT_ACCESS_KEY_ID = ''; assert.equal(publicationTarget(), null);
  settings.WIKI_SNAPSHOT_ACCESS_KEY_ID = 'fixture';
  settings.WIKI_SNAPSHOT_SCOPE = 'images';
  assert.ok(serving('images')); assert.equal(serving('catalog'), null);
  settings.WIKI_SNAPSHOT_MODE = 'publish';
  assert.equal(serving('images'), null); assert.ok(publicationTarget());
  settings.VERCEL_ENV = 'production'; assert.equal(publicationTarget(), null);
  settings.WIKI_SNAPSHOT_TARGET = 'production';
  settings.WIKI_SNAPSHOT_BUCKET = 'rdwiki'; assert.equal(publicationTarget(), null);
  settings.WIKI_SNAPSHOT_BUCKET = 'other-media'; settings.S3_BUCKET_NAME = 'other-media';
  assert.equal(publicationTarget(), null);
});

test('private snapshots with isolated Postgres and a conditional S3 double', async t => {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  await db.exec(fs.readFileSync('tests/fixtures/wiki.sql', 'utf8'));
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; ALTER TABLE categories ALTER COLUMN document_id TYPE varchar;');
  await db.exec((await import('../scripts/setup-image-replacements.mjs')).imageReplacementSchema);
  await db.exec(`INSERT INTO categories(id,name,document_id,uploader,mode_tags) VALUES(32,'가이드',73,'secret',ARRAY['rpg']);
    INSERT INTO documents(id,title,path,tags,uploader) VALUES(73,'가이드','32','태그','secret'),(74,'테스트','32','','secret');
    INSERT INTO document_contents(document_id,content) VALUES(73,'[{"text":"first"}]'),(74,'[]');
    INSERT INTO images(id,s3_key,url) VALUES(1,'images/1/a.png','${media}images/1/a.png'),(2,'images/2/b.png','${media}images/2/b.png');
    INSERT INTO image_versions(image_id,s3_key,url,name,mime_type) VALUES
      (1,'images/1/old.png','${media}images/1/old.png','hidden','image/png'),
      (2,'images/2/old.png','${media}images/2/old.png','hidden','image/png');
    INSERT INTO image_variants(image_id,style,s3_key,url,name,mime_type)
      VALUES(1,'3d','images/1/3d.png','${media}images/1/3d.png','hidden','image/png');`);
  await db.exec(migration);
  const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0 });
  await server.start();
  const queries = [], uploads = [], callbacks = [], reads = [], objects = new Map(), cache = new Map();
  const sql = postgres({host:'127.0.0.1',port:server.server.address().port,database:'postgres',username:'postgres',password:'postgres',
    prepare:false,max:1,onnotice(){},debug:(_,query)=>queries.push(query)});
  t.after(async () => { await sql.end(); await server.stop(); await db.close(); });
  const settings = env();
  const dbModule = { sql, runDbRead: (_name, fn) => fn(), withTx: fn => sql.begin(tx => fn(tx)) };
  let role = 'admin', fail = false, isPublic = false, versioned = false, blockPut, corrupt = false;
  const error = status => Object.assign(new Error('S3'), { $metadata: { httpStatusCode: status } });
  const command = name => class { constructor(input) { this.input = input; this.name = name; } };
  const mockS3 = {
    GetPublicAccessBlockCommand: command('ACCESS'), GetBucketVersioningCommand: command('VERSIONS'),
    GetObjectCommand: command('GET'), HeadObjectCommand: command('HEAD'), PutObjectCommand: command('PUT'),
    S3Client: class {
      async send({name,input}) {
        const {Key, Bucket} = input;
        assert.equal(Bucket, settings.WIKI_SNAPSHOT_BUCKET);
        if (name === 'ACCESS') return { PublicAccessBlockConfiguration: {
          BlockPublicAcls:true, IgnorePublicAcls:true, BlockPublicPolicy:true, RestrictPublicBuckets:!isPublic,
        } };
        if (name === 'VERSIONS') return versioned ? {Status:'Enabled'} : {};
        assert.match(Key, /^wiki\/v1\/preview\//);
        if (name === 'PUT' && blockPut) await blockPut();
        const current = objects.get(Key);
        if (name !== 'PUT' && !current) throw error(404);
        if (name === 'HEAD') return current;
        if (name === 'GET') {
          reads.push(Key);
          const body = Buffer.from(current.bytes);
          if (corrupt) body[0] ^= 1;
          return { ContentLength: body.length, Body: { transformToByteArray: async () => body } };
        }
        if (fail) throw error(503);
        if (current ? input.IfMatch !== current.ETag : input.IfNoneMatch !== '*') throw error(412);
        assert.equal(input.CacheControl,'private, no-store');
        assert.equal(input.ChecksumSHA256,require('node:crypto').createHash('sha256').update(input.Body).digest('base64'));
        uploads.push(Key);
        objects.set(Key,{ETag:'"'+uploads.length+'"',Metadata:input.Metadata,bytes:Buffer.from(input.Body)});
        return {};
      }
    },
  };
  const load = makeLoader({
    './db': dbModule, '@/wiki/lib/db':dbModule, '@/app/wiki/lib/db':dbModule,
    'next/cache': {
      unstable_cache: (fn,keys,opts) => async () => {
        const key = JSON.stringify(keys);
        if (!cache.has(key)) cache.set(key,{ tags:opts.tags || [], value:json(await fn()) });
        return cache.get(key).value;
      },
      revalidateTag: tag => { for (const [key,c] of cache) if (c.tags.includes(tag)) cache.delete(key); },
    },
    'next/server': {...require('next/server'),after: fn=>callbacks.push(fn)},
    '@/wiki/lib/requireRole': { requireRole: async allow => allow.includes(role) ? {ok:true} : {ok:false,status:403,error:'FORBIDDEN'} },
    '@aws-sdk/client-s3':mockS3,
  }, { process: { env: settings },console:{...console,error(){}} });
  const api = load('app/api/manage/publications/route.ts');
  const worker = load('app/wiki/lib/publicationWorker.ts');
  const target = load('app/wiki/lib/publicationConfig.ts').publicationTarget();
  const store = load('app/wiki/lib/imageReplacementStore.ts');
  const docs = load('app/wiki/lib/documentCache.ts');
  const bootstrap = load('app/api/bootstrap/route.ts');
  const imageApi = load('app/api/image/replacements/route.ts');
  const {invalidate} = load('app/wiki/lib/cache.ts');
  const request = (data, origin = 'https://wiki.test') => new NextRequest('https://wiki.test/api/manage/publications',
    {method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)});
  const get = path => new NextRequest('https://wiki.test'+path);
  const drain = () => worker.drainPublications(target,12);
  const pending = () => sql`SELECT kind,part FROM rdwiki_publish.jobs WHERE version<>published ORDER BY kind,part`;
  const run = async () => { for (const fn of callbacks.splice(0)) await fn(); };
  const snapshot = key => JSON.parse(objects.get('wiki/v1/preview/'+key+'.json').bytes).payload;
  await t.test('RLS and schema grants protect queue state, with no implicit binding',async()=>{
    const [acl]=await sql`SELECT has_schema_privilege('anon','rdwiki_publish','USAGE') AS a,
      has_schema_privilege('authenticated','rdwiki_publish','USAGE') AS b,
      (SELECT bool_and(relrowsecurity) FROM pg_class WHERE relnamespace='rdwiki_publish'::regnamespace AND relkind='r') AS rls`;
    assert.deepEqual(acl,{a:false,b:false,rls:true});
    await assert.rejects(drain(),/target mismatch/);
    assert.equal(objects.size,0);
    await sql`UPDATE rdwiki_publish.control SET target='preview', bucket='different-bucket'`;
    await assert.rejects(drain(),/target mismatch/);
    await sql`UPDATE rdwiki_publish.control SET bucket=${target.bucket}`;
    await assert.rejects(drain(),/target mismatch/);
    await sql`UPDATE rdwiki_publish.control SET wiki_enabled=true`;
  });
  await t.test('admin authorization, same origin and a fixed target are required',async()=>{
    role='writer'; assert.equal((await api.GET()).status,403); assert.equal((await api.POST(request({action:'drain'}))).status,403);
    role='admin'; assert.equal((await api.POST(request({action:'drain'},'https://other.test'))).status,403);
    assert.equal((await api.POST(request({action:'rebuild',kind:'images',part:8}))).status,400);
    assert.equal(objects.size,0);
  });
  await t.test('a public or versioned bucket is rejected before any PUT',async()=>{
    for(const open of [true,false]) {
      isPublic=open; versioned=!open;
      assert.equal((await drain()).failed,11);
      assert.equal(objects.size,0);
      await sql`UPDATE rdwiki_publish.jobs SET retry_at=now()`;
    }
    isPublic=false; versioned=false;
  });
  await t.test('seed eight partitions, one directory and two documents without publishing administrative fields',async()=>{
    const res=await api.POST(request({action:'drain'})); assert.equal(res.status,200);
    assert.equal((await res.json()).result.published,11);
    assert.equal((await pending()).length,0);
    for (const x of objects.values()) assert.doesNotMatch(x.bytes.toString(),/uploader|secret|hidden|password_hash/);
    const live = await store.readImageManifest();
    const initial = await imageApi.GET(get('/api/image/replacements'));
    assert.equal(initial.headers.get('x-wiki-image-source'),'snapshot');
    assert.deepEqual(await initial.json(),json(live));
    assert.equal((await store.getImageManifest()).etag,initial.headers.get('etag'));
    const body=await docs.getDocumentByIdFresh(73);
    assert.deepEqual(json(await docs.getCachedDocumentById(73)),json(body));
    const publicCatalog=await (await bootstrap.GET(get('/api/bootstrap'))).json();
    const rawCatalog=await (await bootstrap.GET(get('/api/bootstrap?fresh=1'))).json();
    assert.deepEqual(publicCatalog,rawCatalog);
    const links=await load('app/wiki/lib/siteNavigation.server.ts').getSiteCategoryLinks();
    assert.equal(links.find(x=>x.key==='guide').documentId,73);
  });
  await t.test('repeated reads use zero SQL and zero S3 GETs while warm',async()=>{
    const before=queries.length, files=reads.length;
    for(let i=0;i<10;i++) {
      assert.equal((await docs.getCachedDocumentById(73)).content[0].text,'first');
      assert.ok((await store.getImageManifest()).aliases['images/1/old.png']);
      assert.equal((await bootstrap.GET(get('/api/bootstrap'))).status,200);
    }
    assert.equal(queries.length,before); assert.equal(reads.length,files);
  });
  await t.test('a category-only edit leaves all image parts and document bodies alone',async()=>{
    const count=uploads.length;
    await sql`UPDATE categories SET name='안내' WHERE id=32`;
    await sql`UPDATE documents SET is_featured=(id=73) WHERE path='32'`;
    invalidate('category:list'); await run();
    assert.deepEqual(uploads.slice(count),['wiki/v1/preview/catalog/0.json']);
    assert.equal((await (await bootstrap.GET(get('/api/bootstrap'))).json()).categories.find(x=>x.id===32).name,'안내');
  });
  await t.test('a rolled-back write cannot publish or dirty a part',async()=>{
    await assert.rejects(sql.begin(async tx=>{await tx`UPDATE documents SET title='no' WHERE id=73`; throw Error('rollback');}));
    assert.equal((await pending()).length,0);
  });
  await t.test('a variant change updates just one part and reuses the other seven',async()=>{
    const count=uploads.length, before=reads.length;
    await sql`UPDATE image_variants SET url=${media+'images/1/new3d.png'},s3_key='images/1/new3d.png' WHERE image_id=1`;
    store.invalidateImageAliases();
    assert.deepEqual(json(await pending()),[{kind:'images',part:1}]);
    assert.equal(callbacks.length,1);
    await run();
    assert.deepEqual(uploads.slice(count),['wiki/v1/preview/images/1.json']);
    const response=await imageApi.GET(get('/api/image/replacements'));
    assert.equal((await response.json()).variants['images/1/a.png']['3d'],media+'images/1/new3d.png');
    assert.equal(reads.length-before,1);
  });
  await t.test('failed uploads retain the saved document, retries publish its latest version and no other body',async()=>{
    await sql.begin(async tx=>{
      await tx`UPDATE documents SET title='changed' WHERE id=73`;
      await tx`UPDATE document_contents SET content='[{"text":"latest"}]' WHERE document_id=73`;
    });
    invalidate('doc:list'); fail=true; await run(); fail=false;
    assert.equal((await pending()).length,2);
    assert.equal((await docs.getCachedDocumentById(73)).content[0].text,'latest');
    const count=uploads.length;
    await sql`UPDATE rdwiki_publish.jobs SET retry_at=now() WHERE published<>version`;
    assert.equal(callbacks.length,1);
    await run();
    assert.equal((await pending()).length,0);
    assert.deepEqual(uploads.slice(count).sort(),['wiki/v1/preview/catalog/0.json','wiki/v1/preview/document/73.json']);
    assert.equal(snapshot('document/73').title,'changed');
    assert.equal(snapshot('document/73').content[0].text,'latest');
  });
  await t.test('late publisher cannot overwrite a newer revision or acknowledge the wrong job',async()=>{
    await sql`UPDATE document_contents SET content='[{"text":"slow"}]' WHERE document_id=73`;
    let resume, reached;
    const hold=new Promise(r=>resume=r); const ready=new Promise(r=>reached=r);
    blockPut=()=>{blockPut=undefined;reached();return hold;};
    const slow=drain(); await Promise.race([ready, slow.then(()=>assert.fail('expected a paused PUT'))]);
    await sql`UPDATE document_contents SET content='[{"text":"newer"}]' WHERE document_id=73`;
    assert.equal((await drain()).published,1);
    resume(); await slow;
    assert.equal(snapshot('document/73').content[0].text,'newer');
    assert.equal((await pending()).length,0);
  });
  await t.test('a corrupt object is rejected, a rebuild can repair it and an expired worker lease is recovered',async()=>{
    cache.clear(); corrupt=true;
    const recovered = await imageApi.GET(get('/api/image/replacements'));
    assert.equal(recovered.headers.get('x-wiki-image-source'),'fallback');
    assert.deepEqual(await recovered.json(),json(await store.readImageManifest()));
    assert.equal((await docs.getCachedDocumentById(73)).content[0].text,'newer'); corrupt=false;
    await worker.rebuildPart(target,'document',73);
    await sql`UPDATE rdwiki_publish.jobs SET retry_at=now()+interval '1 minute' WHERE version<>published`;
    assert.equal((await drain()).claimed,0);
    await sql`UPDATE rdwiki_publish.jobs SET retry_at=now()-interval '1 second' WHERE version<>published`;
    assert.equal((await drain()).published,1);
  });
  await t.test('deletes retire aliases and replace the old document with a tombstone',async()=>{
    await sql`DELETE FROM images WHERE id=1`;
    await sql`DELETE FROM document_contents WHERE document_id=73`;
    await sql`DELETE FROM documents WHERE id=73`;
    invalidate('doc:list');store.invalidateImageAliases();
    assert.equal(await docs.getCachedDocumentById(73),null);
    await run(); assert.equal(snapshot('document/73'),null);
    assert.deepEqual(snapshot('images/1'),{aliases:{},variants:{}});
    assert.equal(snapshot('catalog/0').documents.some(d=>d.id===73),false);
    assert.equal((await pending()).length,0);
  });
  await t.test('rollback disables capture without removing original documents or media',async()=>{
    await sql.unsafe(fs.readFileSync(dir+'disable-triggers.proposed.sql','utf8'));
    await sql`UPDATE documents SET title='ok' WHERE id=74`;
    assert.equal((await pending()).length,0);
    assert.equal((await sql`SELECT count(*)::int AS n FROM images`)[0].n,1);
  });
});
