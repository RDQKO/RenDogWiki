import 'server-only';
import { createHash } from 'node:crypto';
import {
  DeleteObjectCommand, GetObjectCommand, GetBucketVersioningCommand, GetPublicAccessBlockCommand,
  HeadObjectCommand, PutObjectCommand, S3Client,
} from '@aws-sdk/client-s3';
import { type PublicationKind, type PublicationTarget, validPublicationPart } from './publicationConfig';

const MAX_BYTES = 1_500_000;
export type PublicationKey = { kind: PublicationKind; part: number; version: string };
let client: S3Client | undefined;
function s3() {
  return client ??= new S3Client({
    region: process.env.WIKI_SNAPSHOT_REGION || process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.WIKI_SNAPSHOT_ACCESS_KEY_ID!,
      secretAccessKey: process.env.WIKI_SNAPSHOT_SECRET_ACCESS_KEY!,
    },
    maxAttempts: 2,
  });
}
// Refuse an unverified, public or previously versioned destination before each non-empty batch.
export async function verifyPublicationBucket(target: PublicationTarget) {
  const input = { Bucket: target.bucket };
  const options = { abortSignal: AbortSignal.timeout(4000) };
  const [access, versioning] = await Promise.all([
    s3().send(new GetPublicAccessBlockCommand(input), options),
    s3().send(new GetBucketVersioningCommand(input), options),
  ]);
  const block = access.PublicAccessBlockConfiguration;
  if (!block?.BlockPublicAcls || !block.IgnorePublicAcls || !block.BlockPublicPolicy ||
      !block.RestrictPublicBuckets || versioning.Status) {
    throw new Error('Private unversioned snapshot bucket required');
  }
}

function object(target: PublicationTarget, job: PublicationKey) {
  if (!validPublicationPart(job.kind, job.part) || !/^[1-9][0-9]*$/.test(job.version)) {
    throw new Error('Invalid publication identity');
  }
  return { Bucket: target.bucket, Key: 'wiki/v1/' + target.channel + '/' + job.kind + '/' + job.part + '.json' };
}
const digestOf = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

// Only one current object per item. An old worker cannot overwrite a newer write.
// The private bucket must not expose earlier object versions or have a public CDN origin.
export async function writePublication(target: PublicationTarget, job: PublicationKey, payload: unknown) {
  const location = object(target, job);
  const bytes = Buffer.from(JSON.stringify({ kind: job.kind, part: job.part, version: job.version, payload }));
  if (bytes.length > MAX_BYTES) throw new Error('Publication too large');
  const digest = digestOf(bytes);
  let etag: string | undefined;
  try {
    const previous = await s3().send(new HeadObjectCommand(location), { abortSignal: AbortSignal.timeout(3000) });
    if (!previous.ETag || !previous.Metadata?.revision ||
        BigInt(previous.Metadata.revision) > BigInt(job.version)) throw new Error('Unexpected object version');
    etag = previous.ETag;
  } catch (error) {
    if ((error as { $metadata?: { httpStatusCode: number } }).$metadata?.httpStatusCode !== 404) throw error;
  }
  await s3().send(new PutObjectCommand({
    ...location, Body: bytes, ContentType: 'application/json', CacheControl: 'private, no-store',
    Metadata: { revision: job.version }, ChecksumSHA256: Buffer.from(digest, 'hex').toString('base64'),
    ...(etag ? { IfMatch: etag } : { IfNoneMatch: '*' }),
  }), { abortSignal: AbortSignal.timeout(5000) });
  return digest;
}

export async function readPublication(target: PublicationTarget, job: PublicationKey, digest: string) {
  const result = await s3().send(new GetObjectCommand(object(target, job)), { abortSignal: AbortSignal.timeout(3000) });
  if (!result.Body || !result.ContentLength || result.ContentLength > MAX_BYTES) {
    if (result.Body && 'destroy' in result.Body) result.Body.destroy();
    throw new Error('Invalid snapshot length');
  }
  const bytes = await result.Body.transformToByteArray();
  if (bytes.length !== result.ContentLength || digestOf(bytes) !== digest) throw new Error('Snapshot digest mismatch');
  const json = JSON.parse(Buffer.from(bytes).toString('utf8'));
  if (json.version !== job.version || json.kind !== job.kind || json.part !== job.part ||
      !Object.hasOwn(json, 'payload')) throw new Error('Snapshot identity mismatch');
  return json.payload as unknown;
}

export async function retireArchive(target: PublicationTarget, digest: string) {
  if (target.channel !== 'production' || target.scope !== 'wiki' ||
      target.bucket !== 'rendogwiki-snapshots-snapshotbucket-xpzmd3pswkhc' ||
      digest !== '92f9185f877eea48bb813620ead29cca4cdacff309a0525b674e33d00dd9b408')
    throw new Error('Unexpected archive');
  await verifyPublicationBucket(target);
  const key = { Bucket: target.bucket, Key: 'wiki/v1/production/review/20261225-' + digest + '.gz' };
  const head = async () => {
    try { return await s3().send(new HeadObjectCommand(key)); }
    catch (error) {
      if ((error as Error).name === 'NotFound') return null;
      throw error;
    }
  };
  const old = await head();
  if (!old) return 'removed';
  if (old.ContentLength === 0) return 'empty';
  if (!old.ETag || old.ContentLength !== 514058) throw new Error('Unexpected length');
  const guarded = { ...key, IfMatch: old.ETag };
  const file = await s3().send(new GetObjectCommand(guarded));
  if (!file.Body || digestOf(await file.Body.transformToByteArray()) !== digest)
    throw new Error('Archive mismatch');
  try {
    await s3().send(new DeleteObjectCommand(guarded));
  } catch (error) {
    if ((error as Error).name !== 'AccessDenied') throw error;
    // The publisher may have PutObject only. In this unversioned bucket an
    // empty conditional replacement erases the bytes without a delete grant.
    await s3().send(new PutObjectCommand({ ...guarded, Body: Buffer.alloc(0), CacheControl:'private, no-store' }));
  }
  const remaining = await head();
  if (remaining && remaining.ContentLength !== 0) throw new Error('Archive still present');
  return remaining ? 'empty' : 'removed';
}
