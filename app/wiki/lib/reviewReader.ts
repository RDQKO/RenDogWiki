import 'server-only';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { unstable_cache } from 'next/cache';
import { sql } from '@/wiki/lib/db';
import { serving, type PublicationTarget } from './publicationConfig';
import { getReviewMember } from './publicationStorage';

export const reviewTag = 'wiki:review:20261225:visibility';
type Entry = { document_id: number; offset_bytes: number; size: number; original_sha: string };
export type Review = { target: PublicationTarget; digest: string; entries: Entry[] };

// Resolve visibility before selecting a body or a search cache. The editor and
// the regular publication worker continue to read and publish the latest copy.
export async function publicReview(): Promise<Review | null> {
  const target = serving('document');
  if (target?.channel !== 'production') return null;
  const { digest, entries } = await unstable_cache(async () => {
    const [control] = await sql`
      SELECT r.enabled, r.archive_sha FROM rdwiki_publish.review_control_20261225 r
      JOIN rdwiki_publish.control c ON c.singleton AND c.wiki_enabled
        AND c.target='production' AND c.bucket=${target.bucket}
      WHERE r.singleton AND r.published_at IS NOT NULL`;
    if (!control) throw new Error('Review state unavailable');
    if (!control.enabled) return { digest: null, entries: [] };
    const rows = await sql<Entry[]>`
      SELECT document_id, offset_bytes, octet_length(body_gz) AS size, original_sha
      FROM rdwiki_publish.review_20261225 ORDER BY offset_bytes`;
    return { digest: String(control.archive_sha), entries: Array.from(rows) };
  }, [reviewTag, target.bucket], { tags: [reviewTag], revalidate: 60 })();
  return digest ? { target, digest, entries } : null;
}

function decode(bytes: Uint8Array, entry: Entry): unknown[] {
  const raw = gunzipSync(bytes, { maxOutputLength: 1_500_000 });
  if (createHash('sha256').update(raw).digest('hex') !== entry.original_sha)
    throw new Error('Invalid review copy');
  const content = JSON.parse(raw.toString('utf8'));
  if (!Array.isArray(content)) throw new Error('Invalid review content');
  return content;
}

// Never fall back to a pending edit if the archive cannot be read.
export async function originalBody(review: Review, entry: Entry) {
  return unstable_cache(async () => {
    try {
      return decode(await getReviewMember(review.target, review.digest, entry.offset_bytes, entry.size), entry);
    } catch {
      const [backup] = await sql`SELECT body_gz FROM rdwiki_publish.review_20261225
        WHERE document_id=${entry.document_id}`;
      return decode(backup.body_gz, entry);
    }
  }, ['review:body:v1', review.digest, String(entry.document_id), entry.original_sha],
  { revalidate: 86400 })();
}

// Search reads a single range for the whole compressed archive on a cold
// worker, instead of issuing a separate S3 request for every search candidate.
export async function reviewBodies(review: Review) {
  const last = review.entries.at(-1);
  if (!last) return new Map<number, unknown[]>();
  try {
    const bytes = await getReviewMember(review.target, review.digest, 0, last.offset_bytes + last.size);
    return new Map(review.entries.map(entry => [entry.document_id,
      decode(bytes.subarray(entry.offset_bytes, entry.offset_bytes + entry.size), entry)]));
  } catch {
    const rows = await sql`SELECT document_id, body_gz FROM rdwiki_publish.review_20261225`;
    const byId = new Map(rows.map(row => [row.document_id, row.body_gz]));
    return new Map(review.entries.map(entry => [entry.document_id, decode(byId.get(entry.document_id), entry)]));
  }
}
