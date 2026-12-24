import 'server-only';
import { createHash } from 'node:crypto';
import {
  GetObjectCommand, GetBucketVersioningCommand, GetPublicAccessBlockCommand,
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

// The review archive is a concatenation of independent gzip members. Never
// let a review request address a live publication, or accept a path from the client.
function reviewObject(target: PublicationTarget, digest: string) {
  if (target.channel !== 'production' || target.scope !== 'wiki' || !/^[a-f0-9]{64}$/.test(digest))
    throw new Error('Invalid review target');
  return { Bucket: target.bucket, Key: 'wiki/v1/production/review/20261225-' + digest + '.gz' };
}

export async function putReviewArchive(target: PublicationTarget, digest: string, bytes: Buffer) {
  if (!bytes.length || bytes.length > MAX_BYTES || digestOf(bytes) !== digest) throw new Error('Invalid archive');
  await verifyPublicationBucket(target);
  const location = reviewObject(target, digest);
  try {
    await s3().send(new PutObjectCommand({
      ...location, Body: bytes, ContentType: 'application/gzip', CacheControl: 'private, no-store',
      IfNoneMatch: '*', ChecksumSHA256: Buffer.from(digest, 'hex').toString('base64'),
    }), { abortSignal: AbortSignal.timeout(6000) });
  } catch (e) {
    if ((e as { $metadata?: { httpStatusCode: number } }).$metadata?.httpStatusCode !== 412) throw e;
  }
  const copy = await s3().send(new GetObjectCommand(location), { abortSignal: AbortSignal.timeout(6000) });
  if (!copy.Body || copy.ContentLength !== bytes.length || digestOf(await copy.Body.transformToByteArray()) !== digest)
    throw new Error('Review archive check failed');
}

export async function getReviewMember(target: PublicationTarget, digest: string, start: number, length: number) {
  const result = await s3().send(new GetObjectCommand({
    ...reviewObject(target, digest), Range: 'bytes=' + start + '-' + (start + length - 1),
  }), { abortSignal: AbortSignal.timeout(3500) });
  if (!result.Body || result.ContentLength !== length) throw new Error('Invalid archive range');
  return result.Body.transformToByteArray();
}
