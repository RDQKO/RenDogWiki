import { NextRequest, NextResponse } from 'next/server';
import { CopyObjectCommand, DeleteObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { sql, withTx } from '@/wiki/lib/db';
import { requireRole } from '@/wiki/lib/requireRole';
import { logActivity } from '@/wiki/lib/activity';
import { VIDEO_UPLOAD_LIMIT_BYTES, videoFileType } from '@/wiki/lib/mediaUploadLimits';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const headers = { 'Cache-Control': 'no-store' };
const s3 = new S3Client({ region: process.env.AWS_REGION });
const audience = 'rdwiki-video-upload';
const cacheControl = 'public, max-age=31536000, immutable';
type Intent = {
  userId: number; authVersion: number; folderId: number; name: string;
  size: number; mime: string; nonce: string; temporaryKey: string; key: string;
};
type Image = { id: number; name: string; url: string; s3_key: string; folder_id: number; mime_type: string };
class UploadError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function publicUrl(bucket: string, key: string) {
  const region = process.env.AWS_REGION || 'us-east-1';
  const base = process.env.S3_PUBLIC_BASE_URL || `https://${bucket}.s3${region === 'us-east-1' ? '' : `.${region}`}.amazonaws.com`;
  return `${base.replace(/\/+$/, '')}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

async function folder(id: number) {
  const rows = await sql`SELECT id, name FROM image_folders WHERE id = ${id}`;
  if (!rows.length) throw new UploadError(404, '업로드할 폴더를 찾을 수 없습니다.');
  return rows[0];
}

async function removeTemporary(bucket: string, intent: Intent) {
  try { await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: intent.temporaryKey })); }
  catch (error) { console.error('[video/upload] temporary file cleanup failed', error); }
}

export async function POST(req: NextRequest) {
  const gate = await requireRole(['writer', 'admin']);
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status, headers });
  let intent: Intent | undefined;
  let copied = false;
  let bucket: string | undefined;
  try {
    const origin = req.headers.get('origin');
    if ((origin && origin !== req.nextUrl.origin) || req.headers.get('sec-fetch-site') === 'cross-site') {
      throw new UploadError(403, '현재 사이트에서 다시 업로드해 주세요.');
    }
    if (!req.headers.get('content-type')?.startsWith('application/json') || Number(req.headers.get('content-length') || 0) > 8192) {
      throw new UploadError(400, '올바른 영상 업로드 요청이 필요합니다.');
    }
    const body = await req.json().catch(() => { throw new UploadError(400, '올바른 영상 업로드 요청이 필요합니다.'); });
    const secret = process.env.JWT_SECRET;
    bucket = process.env.S3_BUCKET_NAME;
    if (!secret || !bucket) throw new Error('Video upload storage/signing configuration missing');
    const actor = gate.dbUser;

    if (body.action === 'prepare') {
      if (!Number.isSafeInteger(body.folderId) || body.folderId <= 0 || typeof body.name !== 'string' ||
          !body.name.trim() || body.name.length > 255 || typeof body.type !== 'string' || body.type.length > 100 ||
          !Number.isSafeInteger(body.size) || body.size <= 0) {
        throw new UploadError(400, '영상 파일과 업로드할 폴더를 확인해 주세요.');
      }
      if (body.size > VIDEO_UPLOAD_LIMIT_BYTES) throw new UploadError(413, '영상은 10MB 이하로 선택해 주세요.');
      const mime = videoFileType({ name: body.name, type: body.type });
      if (!mime) throw new UploadError(400, '영상 파일을 선택해 주세요.');
      await folder(body.folderId);
      const nonce = randomUUID();
      const extension = body.name.match(/\.([a-z0-9]{1,10})$/i)?.[1].toLowerCase() || 'mp4';
      intent = { userId: actor.id, authVersion: Number(actor.auth_version || 0), folderId: body.folderId,
        name: body.name, size: body.size, mime, nonce,
        temporaryKey: `images/${body.folderId}/.uploads/${nonce}.${extension}`, key: `images/${body.folderId}/${nonce}.${extension}` };
      const post = await createPresignedPost(s3, {
        Bucket: bucket, Key: intent.temporaryKey, Expires: 300,
        Fields: { 'Content-Type': mime, 'success_action_status': '204', 'x-amz-meta-upload-id': nonce },
        Conditions: [['content-length-range', intent.size, intent.size], { 'Content-Type': mime },
          { success_action_status: '204' }, { 'x-amz-meta-upload-id': nonce }],
      });
      const token = jwt.sign(intent, secret, { algorithm: 'HS256', audience, expiresIn: '15m' });
      return NextResponse.json({ ...post, token }, { headers });
    }

    if (!['complete', 'cancel'].includes(body.action) || typeof body.token !== 'string') {
      throw new UploadError(400, '올바른 영상 업로드 요청이 필요합니다.');
    }
    try { intent = jwt.verify(body.token, secret, { algorithms: ['HS256'], audience }) as Intent; }
    catch { throw new UploadError(400, '업로드 요청이 만료되었습니다. 파일을 다시 선택해 주세요.'); }
    if (intent.userId !== actor.id || intent.authVersion !== Number(actor.auth_version || 0)) {
      throw new UploadError(403, '이 영상의 업로드 권한이 없습니다.');
    }
    if (body.action === 'cancel') {
      await removeTemporary(bucket, intent);
      return NextResponse.json({ success: true }, { headers });
    }
    const selectedFolder = await folder(intent.folderId);
    const upload = intent;
    const storageBucket = bucket;
    const result = await withTx(async tx => {
      // Serialize concurrent completion requests without adding a new DB table.
      await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`video-upload:${upload.key}`}, 0))`;
      const existing = await tx<Image[]>`SELECT * FROM images WHERE s3_key = ${upload.key} LIMIT 1`;
      if (existing[0]) return { image: existing[0], created: false };
      let object;
      try { object = await s3.send(new HeadObjectCommand({ Bucket: storageBucket, Key: upload.temporaryKey })); }
      catch (error) {
        if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) {
          throw new UploadError(400, '영상 전송을 확인하지 못했습니다. 다시 업로드해 주세요.');
        }
        throw error;
      }
      if (object.ContentLength !== upload.size || object.ContentLength > VIDEO_UPLOAD_LIMIT_BYTES ||
          object.ContentType !== upload.mime || object.Metadata?.['upload-id'] !== upload.nonce || !object.ETag) {
        throw new UploadError(400, '전송된 영상의 용량이나 형식을 확인할 수 없습니다.');
      }
      // Copy within S3: video bytes never pass through a Vercel function.
      // The signed POST can only overwrite the temporary key, never this final URL.
      await s3.send(new CopyObjectCommand({ Bucket: storageBucket, Key: upload.key,
        CopySource: `${storageBucket}/${upload.temporaryKey.split('/').map(encodeURIComponent).join('/')}`,
        CopySourceIfMatch: object.ETag, MetadataDirective: 'REPLACE', ContentType: upload.mime,
        CacheControl: cacheControl, ContentDisposition: 'inline' }));
      copied = true;
      const rows = await tx<Image[]>`
        INSERT INTO images (name, folder_id, uploader, s3_key, url, mime_type)
        VALUES (${upload.name}, ${upload.folderId}, ${actor.minecraft_name || actor.username}, ${upload.key},
          ${publicUrl(storageBucket, upload.key)}, ${upload.mime}) RETURNING *
      `;
      return { image: rows[0], created: true };
    });
    await removeTemporary(bucket, upload);
    if (result.created) {
      try {
        await logActivity({ action: 'image.upload', username: actor.minecraft_name || actor.username,
          targetType: 'image', targetId: result.image.id, targetName: upload.name, targetPath: selectedFolder.name,
          meta: { folder_id: upload.folderId, count: 1, ids: [result.image.id], names: [upload.name] } });
      } catch (error) { console.error('[video/upload] activity log failed', error); }
    }
    return NextResponse.json({ images: [result.image], failures: [] }, { headers });
  } catch (error) {
    if (copied && intent && bucket) {
      try {
        const upload = intent;
        const storageBucket = bucket;
        // A lost COMMIT response may still mean success. Check under the same lock.
        const committed = await withTx(async tx => {
          await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`video-upload:${upload.key}`}, 0))`;
          const rows = await tx<Image[]>`SELECT * FROM images WHERE s3_key = ${upload.key} LIMIT 1`;
          if (!rows[0]) await s3.send(new DeleteObjectCommand({ Bucket: storageBucket, Key: upload.key }));
          return rows[0];
        });
        if (committed) {
          await removeTemporary(bucket, intent);
          return NextResponse.json({ images: [committed], failures: [] }, { headers });
        }
      } catch (cleanupError) { console.error('[video/upload] outcome requires verification', cleanupError); }
    }
    if (!(error instanceof UploadError)) console.error('[video/upload]', error);
    return NextResponse.json({ error: error instanceof UploadError ? error.message : '영상 업로드를 완료하지 못했습니다. 다시 시도해 주세요.' },
      { status: error instanceof UploadError ? error.status : 503, headers });
  }
}
