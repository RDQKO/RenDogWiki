const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const { pg_trgm } = require('@electric-sql/pglite/contrib/pg_trgm');
const { PGLiteSocketServer } = require('@electric-sql/pglite-socket');
const postgres = require('postgres');
const jwt = require('jsonwebtoken');
const { NextRequest } = require('next/server');
const { makeLoader } = require('./helpers/load-ts.cjs');

test('media limits accept exactly 10MiB of video, including MIME-empty files, and preserve the image limit', () => {
  const { mediaUploadSizeError, videoFileType, IMAGE_UPLOAD_LIMIT_BYTES, VIDEO_UPLOAD_LIMIT_BYTES } = makeLoader()('app/wiki/lib/mediaUploadLimits.ts');
  assert.equal(videoFileType({ name: '__proto__', type: '' }), null);
  for (const type of ['video/mp4', '', 'application/octet-stream']) {
    assert.equal(mediaUploadSizeError({ name: '공격.MP4', type, size: VIDEO_UPLOAD_LIMIT_BYTES }), null);
    assert.match(mediaUploadSizeError({ name: '공격.MP4', type, size: VIDEO_UPLOAD_LIMIT_BYTES + 1 }), /10MB/);
  }
  assert.equal(mediaUploadSizeError({ name: 'image.png', type: 'image/png', size: IMAGE_UPLOAD_LIMIT_BYTES }), null);
  assert.match(mediaUploadSizeError({ name: 'image.png', type: 'image/png', size: IMAGE_UPLOAD_LIMIT_BYTES + 1 }), /3.9MB/);
});

test('S3 POST policy fixes the key, content type, metadata and exact maximum-size file', async () => {
  const { S3Client } = require('@aws-sdk/client-s3');
  const { createPresignedPost } = require('@aws-sdk/s3-presigned-post');
  const client = new S3Client({ region: 'ap-southeast-2', credentials: { accessKeyId: 'local-test-key', secretAccessKey: 'local-test-secret' } });
  const result = await createPresignedPost(client, { Bucket: 'rdwiki-test', Key: 'images/1/.uploads/test.mp4', Expires: 300,
    Fields: { 'Content-Type': 'video/mp4', 'success_action_status': '204', 'x-amz-meta-upload-id': 'nonce' },
    Conditions: [['content-length-range', 10485760, 10485760], { 'Content-Type': 'video/mp4' },
      { success_action_status: '204' }, { 'x-amz-meta-upload-id': 'nonce' }] });
  const policy = JSON.parse(Buffer.from(result.fields.Policy, 'base64').toString());
  assert.ok(policy.conditions.some(value => Array.isArray(value) && value.join(',') === 'content-length-range,10485760,10485760'));
  assert.ok(policy.conditions.some(value => value.key === 'images/1/.uploads/test.mp4'));
  assert.ok(policy.conditions.some(value => value['Content-Type'] === 'video/mp4'));
  assert.ok(result.fields['X-Amz-Signature']);
  client.destroy();
});

test('direct video upload verifies S3 and commits once against PostgreSQL', async t => {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  await db.exec(fs.readFileSync('tests/fixtures/wiki.sql', 'utf8'));
  await db.exec("INSERT INTO image_folders(id,name) VALUES(1,'무기')");
  const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0 }); await server.start();
  const sql = postgres({ host: '127.0.0.1', port: server.server.address().port, database: 'postgres', username: 'postgres', password: 'postgres', prepare: false, max: 1, onnotice() {} });
  t.after(async () => { await sql.end(); await server.stop(); await db.close(); });
  const objects = new Map(), calls = [], policies = [], logs = [];
  let user, failLog = false, loseCommit = false, failInsert = false;
  const command = kind => class { constructor(input) { this.kind = kind; this.input = input; } };
  const dbModule = { sql, runDbRead: (_label, fn) => fn(), withTx: async fn => {
    const result = await sql.begin(async tx => {
      const output = await fn(tx);
      if (failInsert) { failInsert = false; throw new Error('simulated transaction rollback'); }
      return output;
    });
    if (loseCommit) { loseCommit = false; throw new Error('simulated lost COMMIT response'); }
    return result;
  } };
  process.env.JWT_SECRET = 'video-test-only-signing-key'; process.env.S3_BUCKET_NAME = 'rdwiki-test'; process.env.AWS_REGION = 'ap-southeast-2';
  const load = makeLoader({
    '@/wiki/lib/db': dbModule, '@/app/wiki/lib/db': dbModule,
    '@/app/wiki/lib/auth': { getAuthUser: async () => user },
    '@/wiki/lib/activity': { logActivity: async entry => { if (failLog) throw new Error('simulated log failure'); logs.push(entry); } },
    '@aws-sdk/s3-presigned-post': { createPresignedPost: async (_client, policy) => { policies.push(policy); return { url: 'https://s3.test/', fields: { key: policy.Key } }; } },
    '@aws-sdk/client-s3': { HeadObjectCommand: command('head'), CopyObjectCommand: command('copy'), DeleteObjectCommand: command('delete'), S3Client: class {
      async send(c) {
        calls.push(c);
        if (c.kind === 'head') {
          if (!objects.has(c.input.Key)) throw Object.assign(new Error('missing object'), { $metadata: { httpStatusCode: 404 } });
          return objects.get(c.input.Key);
        }
        if (c.kind === 'copy') { objects.set(c.input.Key, { final: true }); return {}; }
        if (c.kind === 'delete') objects.delete(c.input.Key);
        return {};
      }
    } },
  });
  const route = load('app/api/image/upload/video/route.ts');
  const as = async id => { user = id ? (await sql`SELECT * FROM users WHERE id = ${id}`)[0] : null; };
  const post = (body, headers = {}) => route.POST(new NextRequest('https://wiki.test/api/image/upload/video', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://wiki.test', ...headers }, body: JSON.stringify(body),
  }));
  const prepare = (overrides = {}) => post({ action: 'prepare', folderId: 1, name: '공격.MP4', type: '', size: 10485760, ...overrides });
  const begin = async () => {
    const response = await prepare(); assert.equal(response.status, 200, await response.clone().text());
    const { token } = await response.json(); const intent = jwt.verify(token, process.env.JWT_SECRET);
    objects.set(intent.temporaryKey, { ContentLength: intent.size, ContentType: intent.mime, Metadata: { 'upload-id': intent.nonce }, ETag: '"test-etag"' });
    return { token, intent };
  };
  const finish = token => post({ action: 'complete', token });

  await t.test('signed-out and guest users cannot obtain upload policies', async () => {
    for (const [id, status] of [[null, 401], [4, 403]]) { await as(id); assert.equal((await prepare()).status, status); }
    assert.equal(policies.length, 0); assert.equal(calls.length, 0);
  });
  await as(1);
  await t.test('oversize, non-video, missing folder and cross-site requests are rejected before signing', async () => {
    for (const [values, status] of [[{ size: 10485761 }, 413], [{ name: 'x.png', type: 'image/png' }, 400],
      [{ folderId: 999 }, 404], [{ size: 0 }, 400]]) assert.equal((await prepare(values)).status, status);
    assert.equal((await post({ action: 'prepare' }, { origin: 'https://other.test' })).status, 403);
    assert.equal(policies.length, 0);
  });
  await t.test('another writer, a modified token and an expired token cannot complete or cancel an upload', async () => {
    const { token, intent } = await begin(); await as(2);
    assert.equal((await finish(token)).status, 403);
    assert.equal((await post({ action: 'cancel', token })).status, 403);
    await as(1);
    assert.equal((await finish(token.slice(0, -10) + 'tampered')).status, 400);
    const { iat, exp, aud, ...payload } = intent;
    const expired = jwt.sign(payload, process.env.JWT_SECRET, { audience: 'rdwiki-video-upload', expiresIn: -1 });
    assert.equal((await finish(expired)).status, 400);
    assert.ok(objects.has(intent.temporaryKey));
  });
  await t.test('opaque upload response alone cannot register a missing, wrongly sized or wrongly typed object', async () => {
    for (const problem of ['missing', 'size', 'type', 'metadata']) {
      const { token, intent } = await begin();
      if (problem === 'missing') objects.delete(intent.temporaryKey);
      else {
        const object = objects.get(intent.temporaryKey);
        if (problem === 'size') object.ContentLength++;
        if (problem === 'type') object.ContentType = 'text/html';
        if (problem === 'metadata') object.Metadata = {};
      }
      assert.equal((await finish(token)).status, 400);
      assert.equal((await sql`SELECT id FROM images WHERE s3_key=${intent.key}`).length, 0);
      await post({ action: 'cancel', token }); assert.equal(objects.has(intent.temporaryKey), false);
    }
  });
  await t.test('10MiB registers once, preserves the original, cleans staging and safely retries concurrent completion', async () => {
    const { token, intent } = await begin();
    const [first, second] = await Promise.all([finish(token), finish(token)]);
    assert.equal(first.status, 200, await first.clone().text()); assert.equal(second.status, 200);
    const image = (await first.json()).images[0]; assert.equal(image.id, (await second.json()).images[0].id);
    assert.equal(image.name, '공격.MP4'); assert.equal(image.mime_type, 'video/mp4'); assert.equal(image.folder_id, 1);
    assert.equal(objects.has(intent.temporaryKey), false); assert.ok(objects.has(intent.key));
    const copies = calls.filter(c => c.kind === 'copy' && c.input.Key === intent.key); assert.equal(copies.length, 1);
    assert.equal(copies[0].input.CopySourceIfMatch, '"test-etag"');
    assert.equal(copies[0].input.CacheControl, 'public, max-age=31536000, immutable');
    assert.equal(logs.filter(entry => entry.targetId === image.id).length, 1);
    await post({ action: 'cancel', token }); assert.ok(objects.has(intent.key), 'cancel cannot delete a committed file');
  });
  await t.test('a rolled-back registration removes the final copy and can retry from staging', async () => {
    const { token, intent } = await begin(); failInsert = true;
    assert.equal((await finish(token)).status, 503);
    assert.equal(objects.has(intent.key), false); assert.ok(objects.has(intent.temporaryKey));
    assert.equal((await finish(token)).status, 200); assert.ok(objects.has(intent.key));
  });
  await t.test('a lost commit response and a failed activity log do not delete or duplicate successful uploads', async () => {
    const { token, intent } = await begin(); loseCommit = true;
    assert.equal((await finish(token)).status, 200); assert.ok(objects.has(intent.key));
    assert.equal((await finish(token)).status, 200);
    assert.equal((await sql`SELECT id FROM images WHERE s3_key=${intent.key}`).length, 1);
    const next = await begin(); failLog = true;
    assert.equal((await finish(next.token)).status, 200); assert.ok(objects.has(next.intent.key)); failLog = false;
  });
});
