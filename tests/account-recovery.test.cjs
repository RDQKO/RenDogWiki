const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomBytes, randomUUID, createHash } = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');
const { PGLiteSocketServer } = require('@electric-sql/pglite-socket');
const { pg_trgm } = require('@electric-sql/pglite/contrib/pg_trgm');
const postgres = require('postgres');
const bcrypt = require('bcryptjs');
const { NextRequest } = require('next/server');
const { makeLoader } = require('./helpers/load-ts.cjs');

test('account recovery and deletion stay private, single use and transactional', async (t) => {
  process.env.JWT_SECRET = 'account-recovery-isolated-secret';
  const db = await PGlite.create({ extensions: { pg_trgm } });
  await db.exec(fs.readFileSync('tests/fixtures/wiki.sql', 'utf8'));
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
  const { wikiRevisionSchema } = await import('../scripts/setup-wiki-revision-workflow.mjs');
  const { accountRecoverySchema } = await import('../scripts/setup-account-recovery.mjs');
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
  await sql`UPDATE users SET password_hash=${await bcrypt.hash('OriginalPass123!', 4)}`;
  let authUser = null,
    mailReady = true;
  const jobs = [],
    mails = [];
  const dbModule = { sql, runDbRead: (_label, fn) => fn(), isTransientDbError: () => false };
  const auth = { getAuthUser: async () => authUser };
  const load = makeLoader({
    '@/wiki/lib/db': dbModule,
    '@/app/wiki/lib/db': dbModule,
    './db': dbModule,
    '@/wiki/lib/auth': auth,
    '@/app/wiki/lib/auth': auth,
    'next/server': { ...require('next/server'), after: (job) => jobs.push(job) },
    '@/wiki/lib/accountRecoveryMail': {
      recoveryMailReady: () => mailReady,
      sendAccountRecoveryMail: async (email, data) => mails.push({ email, data }),
    },
  });
  const as = async (id) => {
    authUser = id ? { ...(await sql`SELECT * FROM users WHERE id=${id}`)[0] } : null;
  };
  const request = (path, body, headers = {}) =>
    new NextRequest('http://localhost' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '192.0.2.1', ...headers },
      body: JSON.stringify(body),
    });
  const flush = async () => {
    while (jobs.length) await jobs.shift()();
  };
  const recover = load('app/api/auth/recovery/route.ts').POST,
    reset = load('app/api/auth/reset-password/route.ts').POST;
  t.beforeEach(async () => {
    await sql`DELETE FROM auth_action_limits`;
    jobs.length = 0;
    mails.length = 0;
    mailReady = true;
  });
  const issue = async (username = 'writer', email = 'writer@example.test') => {
    const r = await recover(request('/api/auth/recovery', { kind: 'password', username, email }));
    assert.equal(r.status, 200, await r.clone().text());
    await flush();
    return mails[mails.length - 1]?.data.token;
  };
  await t.test('new recovery tables reject public-role reads', async () => {
    for (const role of ['anon', 'authenticated'])
      for (const table of ['auth_action_limits', 'account_recovery_tokens'])
        await assert.rejects(
          sql.begin(async (tx) => {
            await tx.unsafe(`SET LOCAL ROLE ${role}`);
            await tx.unsafe(`SELECT * FROM ${table}`);
          }),
        );
  });
  await t.test(
    'known and unknown accounts receive the same response before lookup or delivery',
    async () => {
      const known = await recover(
        request('/api/auth/recovery', { kind: 'username', email: 'WRITER@example.test' }),
      );
      const unknown = await recover(
        request('/api/auth/recovery', { kind: 'username', email: 'missing@example.test' }),
      );
      assert.equal(known.status, 200);
      assert.deepEqual(await known.json(), await unknown.json());
      assert.equal(mails.length, 0);
      assert.equal(jobs.length, 2);
      await flush();
      assert.equal(mails.length, 1);
      assert.deepEqual(Array.from(mails[0].data.usernames), ['writer']);
      assert.equal(mails[0].email, 'writer@example.test');
    },
  );
  await t.test(
    'password recovery requires matching verified account information and never returns a token',
    async () => {
      const wrong = await recover(
        request('/api/auth/recovery', {
          kind: 'password',
          username: 'other',
          email: 'writer@example.test',
        }),
      );
      assert.equal(wrong.status, 200);
      await flush();
      assert.equal(mails.length, 0);
      const r = await recover(
        request('/api/auth/recovery', {
          kind: 'password',
          username: 'writer',
          email: 'writer@example.test',
        }),
      );
      const response = await r.json();
      assert.equal(response.token, undefined);
      await flush();
      const token = mails[0].data.token;
      assert.match(token, /^[-_A-Za-z0-9]{43}$/);
      const row = (await sql`SELECT * FROM account_recovery_tokens WHERE user_id=1`)[0];
      assert.equal(row.token_hash, createHash('sha256').update(token).digest('hex'));
      assert.equal(JSON.stringify(row).includes(token), false);
      assert.ok(new Date(row.expires_at) - Date.now() > 19 * 60 * 1000);
    },
  );
  await t.test('valid reset is single use and invalidates previous sessions', async () => {
    const token = await issue();
    await as(1);
    const oldAuth = { ...authUser };
    const previousVersion = oldAuth.auth_version;
    assert.equal(
      (await reset(request('/api/auth/reset-password', { token, newPassword: 'short' }))).status,
      400,
    );
    const response = await reset(
      request('/api/auth/reset-password', { token, newPassword: 'ResetPass123!' }),
    );
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(response.cookies.get('token').value, '');
    const user = (await sql`SELECT * FROM users WHERE id=1`)[0];
    assert.equal(user.auth_version, previousVersion + 1);
    assert.ok(await bcrypt.compare('ResetPass123!', user.password_hash));
    authUser = oldAuth;
    assert.equal((await load('app/wiki/lib/requireRole.ts').requireAuth()).ok, false);
    assert.equal(
      (await reset(request('/api/auth/reset-password', { token, newPassword: 'TryAgain123!' })))
        .status,
      410,
    );
  });
  await t.test(
    'expired tokens and tokens issued before a session rotation cannot reset a password',
    async () => {
      const token = await issue();
      await sql`UPDATE account_recovery_tokens SET expires_at=NOW()-INTERVAL '1 second' WHERE user_id=1`;
      assert.equal(
        (
          await reset(
            request('/api/auth/reset-password', { token, newPassword: 'ExpiredPass123!' }),
          )
        ).status,
        410,
      );
      const next = await issue();
      await sql`UPDATE users SET auth_version=auth_version+1 WHERE id=1`;
      assert.equal(
        (
          await reset(
            request('/api/auth/reset-password', { token: next, newPassword: 'OldSession123!' }),
          )
        ).status,
        410,
      );
    },
  );
  await t.test('only the latest recovery link is accepted', async () => {
    const before = await issue(),
      latest = await issue();
    assert.notEqual(before, latest);
    assert.equal(
      (
        await reset(
          request('/api/auth/reset-password', { token: before, newPassword: 'OldLinkPass123!' }),
        )
      ).status,
      410,
    );
    assert.equal(
      (
        await reset(
          request('/api/auth/reset-password', { token: latest, newPassword: 'NewestPass123!' }),
        )
      ).status,
      200,
    );
  });
  await t.test(
    'recovery limits apply to unknown addresses as well and missing SMTP is an operational error',
    async () => {
      for (let i = 0; i < 3; i++)
        assert.equal(
          (
            await recover(
              request('/api/auth/recovery', { kind: 'username', email: 'absent@example.test' }),
            )
          ).status,
          200,
        );
      const limited = await recover(
        request(
          '/api/auth/recovery',
          { kind: 'username', email: 'absent@example.test' },
          { 'x-forwarded-for': '192.0.2.2' },
        ),
      );
      assert.equal(limited.status, 429);
      assert.ok(Number(limited.headers.get('Retry-After')) > 0);
      await flush();
      assert.equal(mails.length, 0);
      mailReady = false;
      assert.equal(
        (
          await recover(
            request('/api/auth/recovery', { kind: 'username', email: 'writer@example.test' }),
          )
        ).status,
        503,
      );
    },
  );
  await t.test(
    'limits clean a bounded number of expired keys while preserving the active window',
    async () => {
      for (let i = 0; i < 40; i++)
        await sql`INSERT INTO auth_action_limits(key_hash,window_start) VALUES(${createHash(
          'sha256',
        )
          .update('expired-' + i)
          .digest('hex')},NOW()-INTERVAL '3 days')`;
      const limiter = load('app/wiki/lib/actionRateLimit.ts'),
        key = limiter.actionKey('test', 'active');
      assert.equal(await limiter.consumeActionLimit(key, 2, 60), null);
      assert.equal(
        (
          await sql`SELECT count(*)::int AS n FROM auth_action_limits WHERE window_start<NOW()-INTERVAL '2 days'`
        )[0].n,
        8,
      );
      assert.equal(await limiter.consumeActionLimit(key, 2, 60), null);
      assert.ok(await limiter.consumeActionLimit(key, 2, 60));
    },
  );
  await t.test('summary reveals pending and reviewing counts to staff only', async () => {
    await sql`INSERT INTO documents(id,title,path,uploader) VALUES(10,'보존할 공용 문서','1','Other')`;
    for (const [requester, status] of [
      [1, 'pending'],
      [2, 'reviewing'],
      [3, 'resolved'],
    ])
      await sql`INSERT INTO document_revision_requests(document_id,document_title,requester_id,client_request_id,kind,description,status) VALUES(10,'보존할 공용 문서',${requester},${randomUUID()},'error','검증용으로 접수한 문서 수정 요청입니다.',${status})`;
    const summary = load('app/api/revision-requests/summary/route.ts').GET;
    await as(null);
    assert.equal((await summary()).status, 401);
    await as(4);
    assert.equal((await summary()).status, 403);
    await as(1);
    assert.equal((await (await summary()).json()).pending, 2);
  });
  await t.test(
    'deletion requires confirmation and current password; a database failure rolls everything back',
    async () => {
      await sql`INSERT INTO image_folders(id,name,uploader) VALUES(1,'유지 폴더','Other')`;
      await sql`INSERT INTO images(id,name,url,folder_id,uploader) VALUES(1,'유지 이미지','https://example.test/preserved.png',1,'Other')`;
      await sql`INSERT INTO chat_messages(id,user_id,text,liked_by,disliked_by) VALUES(1,2,'내가 작성한 채팅',ARRAY[1,2],ARRAY[]::int[])`;
      await sql`INSERT INTO chat_messages(id,user_id,text,reply_to_id,liked_by,disliked_by) VALUES(2,1,'다른 회원의 답글',1,ARRAY[2,3],ARRAY[2])`;
      await as(2);
      const route = load('app/api/auth/me/route.ts').DELETE;
      const remove = (body) =>
        route(
          new NextRequest('http://localhost/api/auth/me', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }),
        );
      assert.equal((await remove({ password: 'OriginalPass123!' })).status, 400);
      assert.equal((await remove({ password: 'wrong', confirm: true })).status, 401);
      await sql.unsafe(
        "CREATE FUNCTION reject_account_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated delete rollback'; END $$; CREATE TRIGGER reject_account_delete BEFORE DELETE ON users FOR EACH ROW EXECUTE FUNCTION reject_account_delete();",
      );
      try {
        assert.equal((await remove({ password: 'OriginalPass123!', confirm: true })).status, 503);
        assert.equal((await sql`SELECT uploader FROM images WHERE id=1`)[0].uploader, 'Other');
        assert.equal(
          (await sql`SELECT reply_to_id FROM chat_messages WHERE id=2`)[0].reply_to_id,
          1,
        );
        assert.equal((await sql`SELECT count(*)::int AS n FROM users WHERE id=2`)[0].n, 1);
      } finally {
        await sql.unsafe(
          'DROP TRIGGER reject_account_delete ON users; DROP FUNCTION reject_account_delete();',
        );
      }
    },
  );
  await t.test(
    'deletion removes credentials and own chat, anonymizes public ownership and clears all sessions',
    async () => {
      await as(2);
      const before = { ...authUser };
      const route = load('app/api/auth/me/route.ts').DELETE;
      const r = await route(
        new NextRequest('http://localhost/api/auth/me', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: 'OriginalPass123!', confirm: true }),
        }),
      );
      assert.equal(r.status, 200, await r.clone().text());
      assert.equal(r.cookies.get('token').value, '');
      assert.equal((await sql`SELECT count(*)::int AS n FROM users WHERE id=2`)[0].n, 0);
      assert.equal(
        (await sql`SELECT count(*)::int AS n FROM chat_messages WHERE user_id=2`)[0].n,
        0,
      );
      const reply = (await sql`SELECT * FROM chat_messages WHERE id=2`)[0];
      assert.equal(reply.reply_to_id, null);
      assert.deepEqual(Array.from(reply.liked_by), [3]);
      assert.equal(reply.disliked_by.length, 0);
      assert.equal(
        (await sql`SELECT uploader FROM documents WHERE id=10`)[0].uploader,
        '탈퇴한 회원',
      );
      assert.equal(
        (await sql`SELECT url FROM images WHERE id=1`)[0].url,
        'https://example.test/preserved.png',
      );
      assert.equal((await sql`SELECT uploader FROM images WHERE id=1`)[0].uploader, '탈퇴한 회원');
      assert.equal(
        (await sql`SELECT requester_id FROM document_revision_requests WHERE status='reviewing'`)[0]
          .requester_id,
        null,
      );
      assert.equal(
        (await sql`SELECT count(*)::int AS n FROM account_security_limits WHERE user_id=2`)[0].n,
        0,
      );
      authUser = before;
      assert.equal((await load('app/wiki/lib/requireRole.ts').requireAuth()).ok, false);
    },
  );
});

test('recovery links use configured origins and keep raw tokens out of request URLs', () => {
  const sent = [];
  const before = { ...process.env };
  process.env.EMAIL_FROM = 'fixture@example.test';
  process.env.EMAIL_PASS = 'fixture-password';
  process.env.NEXT_PUBLIC_SITE_URL = 'https://wiki.example.test';
  delete process.env.VERCEL_ENV;
  const load = makeLoader({
    nodemailer: {
      __esModule: true,
      default: { createTransport: () => ({ sendMail: async (message) => sent.push(message) }) },
    },
  });
  const mail = load('app/wiki/lib/accountRecoveryMail.ts');
  assert.equal(mail.recoverySiteOrigin(), 'https://wiki.example.test');
  process.env.NEXT_PUBLIC_SITE_URL = 'https://user:pass@evil.test';
  assert.throws(() => mail.recoverySiteOrigin());
  process.env.NEXT_PUBLIC_SITE_URL = 'https://wiki.example.test';
  return mail
    .sendAccountRecoveryMail('reader@example.test', { kind: 'password', token: 'a'.repeat(43) })
    .then(() => {
      assert.ok(sent[0].text.includes('/account/reset#token='));
      assert.equal(sent[0].text.includes('?token='), false);
      for (const key of ['EMAIL_FROM', 'EMAIL_PASS', 'NEXT_PUBLIC_SITE_URL', 'VERCEL_ENV'])
        if (before[key] === undefined) delete process.env[key];
        else process.env[key] = before[key];
    });
});
