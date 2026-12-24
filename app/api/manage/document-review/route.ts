import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getDocumentByIdFresh } from '@/wiki/lib/documentCache';
import { reviewTag } from '@/wiki/lib/reviewReader';
import { requireRole } from '@/wiki/lib/requireRole';
import { sql } from '@/wiki/lib/db';
import { serving, type PublicationTarget } from '@/wiki/lib/publicationConfig';


export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
}

async function settings(target: PublicationTarget) {
  const [state] = await sql`
    select r.enabled, r.archive_sha, r.published_at is not null as ready
    from rdwiki_publish.review_control_20261225 r
    join rdwiki_publish.control c on c.singleton and c.wiki_enabled and c.target='production' and c.bucket=${target.bucket}
    where r.singleton`;
  return state;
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
      select document_id
      from rdwiki_publish.review_20261225 where document_id=${Number(id)}`;
    if (!entry) return json({}, 404);
    if (req.nextUrl.searchParams.get('version') !== 'after') return json({}, 400);
    const latest = await getDocumentByIdFresh(Number(id));
    if (!latest || !(await settings(target))?.enabled) return json({}, 404);
    return json({ id: latest.id, content: latest.content });
  } catch {
    return json({}, 503);
  }
}

export async function POST(req: NextRequest) {
  try {
    const target = serving('document');
    if (target?.channel !== 'production') return json({}, 404);
    const auth = await requireRole(['admin']);
    if (!auth.ok) return json({}, auth.status);
    if (req.headers.get('origin') !== req.nextUrl.origin ||
        req.headers.get('content-type')?.split(';')[0] !== 'application/json') return json({}, 403);
    const { enabled } = await req.json();
    if (typeof enabled !== 'boolean' || !(await settings(target))?.ready) return json({}, 400);
    await sql`update rdwiki_publish.review_control_20261225 set enabled=${enabled} where singleton and published_at is not null`;
    revalidateTag(reviewTag);
    return json({ enabled });
  } catch {
    return json({}, 503);
  }
}
