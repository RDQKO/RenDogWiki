const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');
const { pg_trgm } = require('@electric-sql/pglite/contrib/pg_trgm');
const { PGLiteSocketServer } = require('@electric-sql/pglite-socket');
const postgres = require('postgres');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { NextRequest } = require('next/server');
const { makeLoader } = require('./helpers/load-ts.cjs');

test('revision requests, account revocation and media inventory use isolated PostgreSQL', async (t) => {
  process.env.JWT_SECRET = 'isolated-revision-test-secret';
  const db = await PGlite.create({ extensions: { pg_trgm } });
  await db.exec(fs.readFileSync('tests/fixtures/wiki.sql', 'utf8'));
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
  const { wikiRevisionSchema } = await import('../scripts/setup-wiki-revision-workflow.mjs');
  const { imageReplacementSchema } = await import('../scripts/setup-image-replacements.mjs');
  const { accountRecoverySchema } = await import('../scripts/setup-account-recovery.mjs');
  await db.exec(imageReplacementSchema);
  await db.exec(wikiRevisionSchema);
  await db.exec(wikiRevisionSchema);
  await db.exec(accountRecoverySchema);
  await db.exec(accountRecoverySchema);
  const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0 });
  await server.start();
  const sql = postgres({
    host: '127.0.0.1',
    port: server.server.address().port,
    database: 'postgres',
    username: 'postgres',
    password: 'postgres',
    prepare: false,
    max: 1,
    onnotice() {},
  });
  t.after(async () => {
    await sql.end();
    await server.stop();
    await db.close();
  });
  await sql`INSERT INTO users(id,username,email,minecraft_name,role) VALUES(5,'reader','reader@example.test','Reader','guest'),(6,'rate','rate@example.test','Rate','guest')`;
  await sql`UPDATE users SET password_hash=${await bcrypt.hash('BeforeTest123!', 4)}`;
  for (let id = 81; id <= 99; id++)
    await sql`INSERT INTO documents(id,title,path) VALUES(${id},${'문서 ' + id},'1')`;
  let tokenUser = null;
  const as = async (id) => {
    tokenUser = id ? { ...(await sql`SELECT * FROM users WHERE id=${id}`)[0] } : null;
  };
  const auth = { getAuthUser: async () => tokenUser },
    dbModule = {
      sql,
      runDbRead: (_label, fn) => fn(),
      isTransientDbError: () => false,
    };
  const load = makeLoader(
    {
      '@/wiki/lib/db': dbModule,
      '@/app/wiki/lib/db': dbModule,
      './db': dbModule,
      '@/wiki/lib/auth': auth,
      '@/app/wiki/lib/auth': auth,
      '@wiki/lib/activity': { logActivity: async () => {} },
      'next/cache': { unstable_cache: (fn) => fn, revalidateTag() {} },
    },
    {
      fetch: async () => Response.json({ id: '0123456789abcdef0123456789abcdef' }),
    },
  );
  const req = (path, body, method = 'POST', headers = {}) =>
    new NextRequest('http://localhost' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const ctx = (id) => ({ params: Promise.resolve({ id: String(id) }) });
  const route = load('app/api/revision-requests/route.ts'),
    detail = load('app/api/revision-requests/[id]/route.ts');
  const body = (documentId = 81) => ({
    documentId,
    kind: 'error',
    description: '검증용으로 잘못 기재된 수치입니다.',
    section: '기본 정보',
    suggestion: '실제 수치로 수정해주세요.',
    clientRequestId: randomUUID(),
  });
  let id;
  await t.test(
    'new tables deny direct public-role reads and migration keeps existing folders',
    async () => {
      for (const role of ['anon', 'authenticated'])
        for (const table of ['document_revision_requests', 'account_security_limits'])
          await assert.rejects(
            sql.begin(async (tx) => {
              await tx.unsafe(`SET LOCAL ROLE ${role}`);
              await tx.unsafe(`SELECT * FROM ${table}`);
            }),
          );
      const tables =
        await sql`SELECT relname,relrowsecurity FROM pg_class WHERE relname IN ('document_revision_requests','account_security_limits')`;
      assert.ok(tables.every((row) => row.relrowsecurity));
      assert.equal((await sql`SELECT count(*)::int AS n FROM users`)[0].n, 6);
    },
  );
  await t.test(
    'ordinary verified members submit once; same retry is safe and changed payload cannot reuse its key',
    async () => {
      await as(null);
      assert.equal((await route.POST(req('/api/revision-requests', body()))).status, 401);
      await as(4);
      assert.equal(
        (
          await route.POST(
            req('/api/revision-requests', body(), 'POST', {
              Origin: 'https://other.test',
            }),
          )
        ).status,
        403,
      );
      assert.equal(
        (await route.POST(req('/api/revision-requests', { ...body(), kind: '__proto__' }))).status,
        400,
      );
      assert.equal(
        (await route.POST(req('/api/revision-requests', { ...body(), description: '짧음' })))
          .status,
        400,
      );
      const payload = body();
      const r = await route.POST(req('/api/revision-requests', payload));
      assert.equal(r.status, 201, await r.clone().text());
      id = (await r.json()).id;
      const replay = await route.POST(req('/api/revision-requests', payload));
      assert.equal(replay.status, 200);
      assert.equal((await replay.json()).id, id);
      assert.equal(
        (
          await route.POST(
            req('/api/revision-requests', {
              ...payload,
              description: '새 내용이므로 이전 요청 번호를 재사용하면 안 됩니다.',
            }),
          )
        ).status,
        409,
      );
      const duplicate = await route.POST(req('/api/revision-requests', body()));
      assert.equal(duplicate.status, 409);
      assert.equal((await duplicate.json()).existingId, id);
      assert.equal((await sql`SELECT count(*)::int AS n FROM document_revision_requests`)[0].n, 1);
    },
  );
  await t.test(
    'request ownership and staff scope do not leak another member’s request or email',
    async () => {
      const mine = await (await route.GET(req('/api/revision-requests', undefined, 'GET'))).json();
      assert.equal(mine.items.length, 1);
      assert.equal(mine.items[0].id, id.toString());
      assert.equal(mine.items[0].email, undefined);
      assert.equal(
        (await route.GET(req('/api/revision-requests?scope=manage', undefined, 'GET'))).status,
        403,
      );
      await as(5);
      assert.equal(
        (await detail.GET(req('/api/revision-requests/' + id, undefined, 'GET'), ctx(id))).status,
        404,
      );
      assert.equal(
        (
          await detail.PATCH(
            req(
              '/api/revision-requests/' + id,
              { expectedVersion: 0, action: 'withdraw' },
              'PATCH',
            ),
            ctx(id),
          )
        ).status,
        404,
      );
      assert.equal(
        (await (await route.GET(req('/api/revision-requests', undefined, 'GET'))).json()).items
          .length,
        0,
      );
    },
  );
  await t.test(
    'review, answer and optimistic conflicts preserve the current processing result',
    async () => {
      await as(1);
      const patch = (b) => detail.PATCH(req('/api/revision-requests/' + id, b, 'PATCH'), ctx(id));
      assert.equal(
        (await patch({ expectedVersion: 0, status: 'resolved', response: '' })).status,
        400,
      );
      assert.equal(
        (
          await patch({
            expectedVersion: 0,
            status: 'reviewing',
            response: '실제 수치를 확인하고 있습니다.',
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await patch({
            expectedVersion: 0,
            status: 'closed',
            response: '오래된 화면',
          })
        ).status,
        409,
      );
      assert.equal(
        (
          await patch({
            expectedVersion: 1,
            status: 'resolved',
            response: '문서의 수치를 수정했습니다.',
          })
        ).status,
        200,
      );
      await as(4);
      const mine = await (
        await detail.GET(req('/api/revision-requests/' + id, undefined, 'GET'), ctx(id))
      ).json();
      assert.equal(mine.status, 'resolved');
      assert.equal(mine.version, 2);
      assert.equal(mine.responder_name, 'Writer');
      const newId = (await (await route.POST(req('/api/revision-requests', body()))).json()).id;
      await as(1);
      assert.equal(
        (await patch({ expectedVersion: 2, status: 'reviewing', response: '' })).status,
        409,
        'cannot reopen beside an active request for the same owner/document',
      );
      await as(4);
      assert.equal(
        (
          await detail.PATCH(
            req(
              '/api/revision-requests/' + newId,
              { expectedVersion: 0, action: 'withdraw' },
              'PATCH',
            ),
            ctx(newId),
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await (
            await detail.GET(req('/api/revision-requests/' + newId, undefined, 'GET'), ctx(newId))
          ).json()
        ).status,
        'cancelled',
      );
    },
  );
  await t.test(
    'concurrent duplicate submits serialize and hourly limit survives separate API calls',
    async () => {
      await as(5);
      const responses = await Promise.all([
        route.POST(req('/api/revision-requests', body(82))),
        route.POST(req('/api/revision-requests', body(82))),
      ]);
      assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
      await as(6);
      for (let doc = 81; doc < 91; doc++)
        assert.equal((await route.POST(req('/api/revision-requests', body(doc)))).status, 201);
      assert.equal((await route.POST(req('/api/revision-requests', body(91)))).status, 429);
      await as(1);
      const first = await (
        await route.GET(req('/api/revision-requests?scope=manage&limit=2', undefined, 'GET'))
      ).json();
      assert.equal(first.items.length, 2);
      assert.ok(first.nextCursor);
      const second = await (
        await route.GET(
          req(
            '/api/revision-requests?scope=manage&limit=2&cursor=' + first.nextCursor,
            undefined,
            'GET',
          ),
        )
      ).json();
      assert.ok(second.items.every((item) => !first.items.some((old) => old.id === item.id)));
    },
  );
  await t.test(
    'inventory supports global, root, video and missing-assignment filters without moving data',
    async () => {
      await sql`INSERT INTO image_folders(id,name,parent_id) VALUES(1,'상위',NULL),(2,'하위',1)`;
      await sql`INSERT INTO images(id,name,url,s3_key,folder_id,mime_type,uploader) VALUES
      (1,'검 100%.png','https://d1y7k8qotewoph.cloudfront.net/images/1/current.png','images/1/current.png',1,'image/png','Writer'),
      (2,'다른 그림.png','https://d1y7k8qotewoph.cloudfront.net/images/2/other.png','images/2/other.png',2,'image/png','Writer'),
      (3,'영상.mp4','https://d1y7k8qotewoph.cloudfront.net/images/2/movie.mp4','images/2/movie.mp4',2,NULL,'Writer'),
      (4,'미분류.png','https://d1y7k8qotewoph.cloudfront.net/images/root.png','images/root.png',NULL,'image/png','Writer')`;
      await sql`INSERT INTO image_variants(image_id,style,s3_key,url,mime_type,name) VALUES(1,'3d','images/1/model.png','https://d1y7k8qotewoph.cloudfront.net/images/1/model.png','image/png','모델')`;
      const inventory = load('app/api/image/inventory/route.ts').GET;
      await as(null);
      assert.equal((await inventory(req('/api/image/inventory', undefined, 'GET'))).status, 401);
      await as(4);
      assert.equal((await inventory(req('/api/image/inventory', undefined, 'GET'))).status, 403);
      await as(1);
      const query = async (q) => {
        const r = await inventory(req('/api/image/inventory?' + q, undefined, 'GET'));
        assert.equal(r.status, 200, await r.clone().text());
        return r.json();
      };
      assert.equal((await query('scope=all')).total, 4);
      assert.equal((await query('folder=0')).items[0].id, 4);
      assert.deepEqual(
        (await query('scope=all&type=video')).items.map((i) => i.id),
        [3],
      );
      assert.deepEqual(
        (await query('scope=all&assignment=3d')).items.map((i) => i.id),
        [1],
      );
      assert.equal((await query('scope=all&assignment=missing-3d')).total, 2);
      assert.equal((await query('scope=all&q=100%25')).total, 1);
      const page = await query('scope=all&limit=2');
      assert.equal(page.items.length, 2);
      assert.equal(page.nextOffset, 2);
      assert.equal((await query('scope=all&limit=2&offset=2')).items.length, 2);
      assert.equal((await sql`SELECT folder_id FROM images WHERE id=1`)[0].folder_id, 1);
    },
  );
  await t.test(
    'media search preserves video MIME types and existing untyped file records',
    async () => {
      await sql`INSERT INTO images(id,name,url,folder_id,mime_type) VALUES
        (5,'썸네일 영상.mp4','https://media.test/opaque-video',1,'video/mp4'),
        (6,'썸네일 기존.MP4','https://media.test/old.MP4?v=1',1,NULL)`;
      const search = load('app/api/image/search/route.ts').GET;
      const view = load('app/api/image/view/route.ts').GET;
      const response = await search(req('/api/image/search?q=' + encodeURIComponent('썸네일'), undefined, 'GET'));
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const rows = await response.json();
      assert.deepEqual(rows.map(row => [row.id, row.mime_type]), [[6, null], [5, 'video/mp4']]);
      const folderRows = await (await view(req('/api/image/view?folder_id=1', undefined, 'GET'))).json();
      for (const row of rows) assert.deepEqual(row, Object.fromEntries(Object.keys(row).map(key => [key, folderRows.find(item => item.id === row.id)[key]])));
      assert.deepEqual(await (await search(req('/api/image/search?q=', undefined, 'GET'))).json(), []);
    },
  );
  await t.test(
    'usage finds historical CDN URLs, encoded keys, icons and variants but rejects an external host',
    async () => {
      await sql`INSERT INTO image_versions(image_id,s3_key,url,mime_type,name) VALUES(1,'images/1/before.png','https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/before.png','image/png','이전')`;
      await sql`INSERT INTO document_contents(document_id,content) VALUES(81,${JSON.stringify([{ type: 'image', url: 'https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/before.png?v=old' }])}),(82,${JSON.stringify([{ type: 'image', url: 'https://evil.test/images/1/before.png' }])})`;
      await sql`UPDATE documents SET icon='https://d1y7k8qotewoph.cloudfront.net/images/1/model.png' WHERE id=83`;
      await sql`UPDATE categories SET icon='https://d1y7k8qotewoph.cloudfront.net/images/1/current.png' WHERE id=1`;
      await sql`UPDATE documents SET icon='https://d1y7k8qotewoph.cloudfront.net/images/1/model.png' WHERE id=83`;
      await sql`UPDATE documents SET icon='https://external.example/images/1/before.png' WHERE id=82`;
      const usage = load('app/api/image/[id]/usage/route.ts').GET;
      const r = await usage(req('/api/image/1/usage', undefined, 'GET'), ctx(1));
      assert.equal(r.status, 200, await r.clone().text());
      const items = (await r.json()).items;
      assert.ok(items.some((i) => i.kind === 'document' && i.id === '81'));
      assert.ok(items.some((i) => i.kind === 'document' && i.id === '83'));
      assert.equal(
        items.some((i) => i.kind === 'document' && i.id === '82'),
        false,
      );
      assert.ok(items.some((i) => i.kind === 'category'));
    },
  );
  await t.test(
    'usage matches encoded and escaped keys, pages metadata only, and rejects suffix matches',
    async () => {
      const key = 'images/1/한글 100%.png';
      const url =
        'https://d1y7k8qotewoph.cloudfront.net/' + key.split('/').map(encodeURIComponent).join('/');
      await sql`INSERT INTO images(id,name,url,s3_key,uploader) VALUES(9,'한글 100%.png',${url},${key},'Writer')`;
      const encodedContent = JSON.stringify([
        { type: 'image', url: url.replace(/%[A-F0-9]{2}/g, (p) => p.toLowerCase()) },
        {
          type: 'paragraph',
          children: [{ text: '본문으로 내려보내면 안 되는 내용'.repeat(8000) }],
        },
      ]).replaceAll('/', String.raw`\/`);
      await sql`INSERT INTO documents(id,title,path) SELECT id,'사용처 '||id,'1' FROM generate_series(1001,1105) id`;
      await sql`INSERT INTO document_contents(document_id,content) SELECT id,${encodedContent} FROM generate_series(1001,1105) id`;
      await sql`INSERT INTO document_contents(document_id,content) VALUES(84,${JSON.stringify([{ url: url + '-other.png' }])}),(85,${JSON.stringify([{ url: 'https://external.test/' + key }])})`;
      const usage = load('app/api/image/[id]/usage/route.ts').GET;
      await as(null);
      assert.equal((await usage(req('/api/image/9/usage', undefined, 'GET'), ctx(9))).status, 401);
      await as(4);
      assert.equal((await usage(req('/api/image/9/usage', undefined, 'GET'), ctx(9))).status, 403);
      await as(1);
      const first = await (
        await usage(req('/api/image/9/usage?limit=9999', undefined, 'GET'), ctx(9))
      ).json();
      assert.equal(first.total, 105);
      assert.equal(first.items.length, 100);
      assert.equal(first.nextOffset, 100);
      assert.ok(
        first.items.every(
          (item) =>
            JSON.stringify(Object.keys(item).sort()) ===
            JSON.stringify(['href', 'id', 'kind', 'name']),
        ),
      );
      assert.ok(
        Buffer.byteLength(JSON.stringify(first)) < 20000,
        'large bodies never appear in API metadata',
      );
      const second = await (
        await usage(req('/api/image/9/usage?offset=100&fresh=1', undefined, 'GET'), ctx(9))
      ).json();
      assert.equal(second.items.length, 5);
      assert.equal(second.nextOffset, null);
      assert.ok(second.items.every((item) => !first.items.some((old) => old.id === item.id)));
      await sql`DELETE FROM documents WHERE id BETWEEN 1001 AND 1105`;
      await sql`DELETE FROM images WHERE id=9`;
    },
  );
  await t.test('usage rate limits manual refreshes per staff account without changing media', async () => {
    const usage = load('app/api/image/[id]/usage/route.ts').GET;
    const { actionKey } = load('app/wiki/lib/actionRateLimit.ts');
    const key = actionKey('image-usage', '1');
    const before = await sql`SELECT id,name,url,s3_key,folder_id,revision FROM images ORDER BY id`;
    await sql`INSERT INTO auth_action_limits(key_hash,attempts,window_start) VALUES(${key},59,NOW())
      ON CONFLICT(key_hash) DO UPDATE SET attempts=59,window_start=NOW()`;
    await as(1);
    assert.equal((await usage(req('/api/image/1/usage?fresh=1', undefined, 'GET'), ctx(1))).status, 200);
    const limited = await usage(req('/api/image/1/usage?fresh=1', undefined, 'GET'), ctx(1));
    assert.equal(limited.status, 429, 'manual refresh cannot bypass the 60-per-minute account limit');
    assert.ok(Number(limited.headers.get('Retry-After')) > 0);
    assert.match(limited.headers.get('Cache-Control'), /no-store, private/);
    await as(2);
    assert.equal((await usage(req('/api/image/1/usage?fresh=1', undefined, 'GET'), ctx(1))).status, 200);
    assert.deepEqual(await sql`SELECT id,name,url,s3_key,folder_id,revision FROM images ORDER BY id`, before);
    await sql`DELETE FROM auth_action_limits WHERE key_hash=${key}`;
  });
  await t.test(
    'nickname preserves existing ownership and revokes the old identity token',
    async () => {
      await as(2);
      const oldToken = { ...tokenUser };
      const ownedRows = [
        ['images', 2],
        ['image_folders', 2],
        ['documents', 99],
        ['categories', 1],
        ['faq_questions', 1],
        ['npc', 1],
        ['village', 1],
        ['head_finder', 1],
      ];
      for (const [table, id] of ownedRows)
        await sql.unsafe(`UPDATE ${table} SET uploader=$1 WHERE id=$2`, ['Other', id]);
      const originalImage = (await sql`SELECT url,folder_id,name FROM images WHERE id=2`)[0];
      const rename = load('app/api/profile/minecraft-name/route.ts').PATCH;
      assert.equal(
        (await rename(req('/api/profile/minecraft-name', { minecraft_name: 'NewName' }, 'PATCH')))
          .status,
        400,
      );
      const r = await rename(req('/api/profile/minecraft-name', { newName: 'NewName' }, 'PATCH'));
      assert.equal(r.status, 200, await r.clone().text());
      const user = (await r.json()).user;
      assert.equal(user.minecraft_name, 'NewName');
      for (const [table, id] of ownedRows)
        assert.equal(
          (await sql.unsafe(`SELECT uploader FROM ${table} WHERE id=$1`, [id]))[0].uploader,
          'NewName',
          table,
        );
      assert.deepEqual(
        (await sql`SELECT url,folder_id,name FROM images WHERE id=2`)[0],
        originalImage,
      );
      const token = jwt.verify(r.cookies.get('token').value, process.env.JWT_SECRET);
      assert.equal(token.auth_version, 1);
      const { requireAuth, canDeleteUploaded } = load('app/wiki/lib/requireRole.ts');
      tokenUser = oldToken;
      assert.equal((await requireAuth()).ok, false);
      tokenUser = token;
      const current = await requireAuth();
      assert.equal(current.ok, true);
      assert.equal(canDeleteUploaded(current.dbUser, 'NewName'), true);
    },
  );
  await t.test(
    'a failed ownership transfer rolls back nickname, session version and media owners together',
    async () => {
      const rename = load('app/api/profile/minecraft-name/route.ts').PATCH;
      await sql.unsafe(`CREATE FUNCTION test_reject_owner_rename() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.uploader='BrokenName' THEN RAISE EXCEPTION 'isolated owner transfer failure'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER test_reject_owner_rename BEFORE UPDATE ON image_folders FOR EACH ROW EXECUTE FUNCTION test_reject_owner_rename();`);
      try {
        const r = await rename(
          req('/api/profile/minecraft-name', { newName: 'BrokenName' }, 'PATCH'),
        );
        assert.equal(r.status, 500);
        const user = (await sql`SELECT minecraft_name,auth_version FROM users WHERE id=2`)[0];
        assert.equal(user.minecraft_name, 'NewName');
        assert.equal(user.auth_version, 1);
        assert.equal((await sql`SELECT uploader FROM images WHERE id=2`)[0].uploader, 'NewName');
        assert.equal((await load('app/wiki/lib/requireRole.ts').requireAuth()).ok, true);
      } finally {
        await sql.unsafe(
          'DROP TRIGGER test_reject_owner_rename ON image_folders; DROP FUNCTION test_reject_owner_rename();',
        );
      }
    },
  );
  await t.test(
    'password rotation invalidates old tokens; logout-all then revokes even the renewed session',
    async () => {
      await as(3);
      const old = { ...tokenUser },
        password = load('app/api/auth/password/route.ts').PUT;
      assert.equal(
        (
          await password(
            req(
              '/api/auth/password',
              { currentPassword: 'wrong', newPassword: 'AfterTest123!' },
              'PUT',
            ),
          )
        ).status,
        401,
      );
      const r = await password(
        req(
          '/api/auth/password',
          { currentPassword: 'BeforeTest123!', newPassword: 'AfterTest123!' },
          'PUT',
        ),
      );
      assert.equal(r.status, 200, await r.clone().text());
      const renewed = jwt.verify(r.cookies.get('token').value, process.env.JWT_SECRET);
      assert.equal(renewed.auth_version, 1);
      const { requireAuth } = load('app/wiki/lib/requireRole.ts');
      tokenUser = old;
      assert.equal((await requireAuth()).ok, false);
      assert.equal(
        (
          await (
            await load('app/api/auth/me/route.ts').GET(req('/api/auth/me', undefined, 'GET'))
          ).json()
        ).loggedIn,
        false,
      );
      tokenUser = renewed;
      assert.equal((await requireAuth()).ok, true);
      const logout = await load('app/api/auth/logout-all/route.ts').POST(
        req('/api/auth/logout-all', { currentPassword: 'AfterTest123!' }),
      );
      assert.equal(logout.status, 200);
      assert.equal(logout.cookies.get('token').value, '');
      assert.equal((await requireAuth()).ok, false);
      assert.ok(
        await bcrypt.compare(
          'AfterTest123!',
          (await sql`SELECT password_hash FROM users WHERE id=3`)[0].password_hash,
        ),
      );
    },
  );
  await t.test(
    'sensitive-action limit persists in SQL rather than only one server process',
    async () => {
      const { accountAttempt } = load('app/wiki/lib/accountSecurity.ts');
      for (let i = 0; i < 10; i++) assert.equal(await accountAttempt(6, 'password'), null);
      const r = await accountAttempt(6, 'password');
      assert.equal(r.status, 429);
      assert.ok(Number(r.headers.get('Retry-After')) > 0);
    },
  );
});

test('image tree filtering keeps ancestors and handles cycles; dates use Korean time', () => {
  const load = makeLoader(),
    { folderPath, filterFolderTree, referencesManagedImage } = load('app/wiki/lib/imageManager.ts');
  const folders = [
      { id: 1, name: '아이템', parent_id: null },
      { id: 2, name: '무기', parent_id: 1 },
      { id: 3, name: '마을', parent_id: null },
    ],
    byId = new Map(folders.map((f) => [f.id, f]));
  assert.deepEqual(
    Array.from(filterFolderTree(folders, '무기').folders, (f) => f.id),
    [1, 2],
  );
  assert.equal(
    folderPath(2, byId)
      .map((f) => f.name)
      .join('/'),
    '아이템/무기',
  );
  assert.equal(
    folderPath(
      1,
      new Map([
        [1, { id: 1, name: 'A', parent_id: 2 }],
        [2, { id: 2, name: 'B', parent_id: 1 }],
      ]),
    ).length,
    2,
  );
  const key = 'images/1/한글.png';
  assert.equal(
    referencesManagedImage(
      {
        url: 'https://d1y7k8qotewoph.cloudfront.net/images/1/%ED%95%9C%EA%B8%80.png',
      },
      new Set([key]),
    ),
    true,
  );
  const { formatWikiDate } = load('app/wiki/lib/wikiDate.ts');
  assert.equal(formatWikiDate('2026-12-01 01:02:00'), '2026.12.01 10:02');
  assert.equal(formatWikiDate('invalid'), '');
});
