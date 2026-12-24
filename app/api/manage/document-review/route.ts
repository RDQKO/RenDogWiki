import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { requireRole } from '@/wiki/lib/requireRole';
import { sql } from '@/wiki/lib/db';
import { serving, type PublicationTarget } from '@/wiki/lib/publicationConfig';
import { getReviewMember, putReviewArchive } from '@/wiki/lib/publicationStorage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
}

const hash = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');

async function settings(target: PublicationTarget) {
  const [state] = await sql`
    select r.enabled, r.archive_sha, r.published_at is not null as ready
    from rdwiki_publish.review_control_20261225 r
    join rdwiki_publish.control c on c.singleton and c.wiki_enabled and c.target='production' and c.bucket=${target.bucket}
    where r.singleton`;
  return state;
}

function parseBody(bytes: Uint8Array, digest: string) {
  const data = gunzipSync(bytes, { maxOutputLength: 1_500_000 });
  if (hash(data) !== digest) throw new Error('Invalid original');
  const content = JSON.parse(data.toString('utf8'));
  if (!Array.isArray(content)) throw new Error('Invalid content');
  return content;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireRole(['admin']);
    if (!auth.ok) return json({}, auth.status);
    const target = serving('document');
    if (target?.channel !== 'production') return json({}, 404);
    const state = await settings(target);
    if (!state) return json({}, 404);
    const id = req.nextUrl.searchParams.get('id');
    if (id === null) {
      const rows = state.enabled ? await sql`select document_id from rdwiki_publish.review_20261225` : [];
      return json({ enabled: state.enabled, ready: state.ready, ids: rows.map(row => row.document_id) });
    }
    if (!state.enabled || !/^[1-9]\d{0,8}$/.test(id)) return json({}, 404);
    const [entry] = await sql`
      select offset_bytes, octet_length(body_gz) as size, original_sha
      from rdwiki_publish.review_20261225 where document_id=${Number(id)}`;
    if (!entry) return json({}, 404);
    let content;
    try {
      const bytes = await getReviewMember(target, state.archive_sha, entry.offset_bytes, entry.size);
      content = parseBody(bytes, entry.original_sha);
    } catch {
      const [backup] = await sql`select body_gz from rdwiki_publish.review_20261225 where document_id=${Number(id)}`;
      content = parseBody(backup.body_gz, entry.original_sha);
    }
    if (!(await settings(target))?.enabled) return json({}, 404);
    return json({ id: Number(id), content });
  } catch {
    return json({}, 503);
  }
}

// One-time publication of a fixed, DB-approved archive. The proof authorizes
// no reads, input data, file selection, edits, or subsequent reactivation.
async function publish(target: PublicationTarget, proof: string) {
  const digest = hash(proof);
  const [state] = await sql`
    select archive_sha from rdwiki_publish.review_control_20261225 r
    join rdwiki_publish.control c on c.singleton and c.wiki_enabled and c.target='production' and c.bucket=${target.bucket}
    where r.singleton and r.publish_hash=${digest} and r.published_at is null`;
  if (!state) return json({}, 403);
  const entries = await sql`select * from rdwiki_publish.review_20261225 order by document_id`;
  let position = 0;
  const bytes = Buffer.concat(entries.map(row => {
    if (row.offset_bytes !== position) throw new Error('Unexpected range');
    parseBody(row.body_gz, row.original_sha);
    position += row.body_gz.length;
    return row.body_gz;
  }));
  await putReviewArchive(target, state.archive_sha, bytes);
  const first = entries[0];
  parseBody(await getReviewMember(target, state.archive_sha, 0, first.body_gz.length), first.original_sha);
  const updated = await sql`
    update rdwiki_publish.review_control_20261225 set enabled=true, published_at=now(), publish_hash=null
    where singleton and publish_hash=${digest} and published_at is null returning enabled`;
  return json({ published: updated.length === 1, count: entries.length });
}

export async function POST(req: NextRequest) {
  try {
    const target = serving('document');
    if (target?.channel !== 'production') return json({}, 404);
    const proof = req.headers.get('x-review-publish');
    if (proof && /^[0-9a-f]{64}$/.test(proof)) return await publish(target, proof);
    const auth = await requireRole(['admin']);
    if (!auth.ok) return json({}, auth.status);
    if (req.headers.get('origin') !== req.nextUrl.origin ||
        req.headers.get('content-type')?.split(';')[0] !== 'application/json') return json({}, 403);
    const { enabled } = await req.json();
    if (typeof enabled !== 'boolean' || !(await settings(target))?.ready) return json({}, 400);
    await sql`update rdwiki_publish.review_control_20261225 set enabled=${enabled} where singleton and published_at is not null`;
    return json({ enabled });
  } catch {
    return json({}, 503);
  }
}
