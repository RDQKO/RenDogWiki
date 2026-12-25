// One release only. No client-supplied bucket, key or payload.
import { createHash } from 'node:crypto';
import { sql } from '@/wiki/lib/db';
import { serving } from '@/wiki/lib/publicationConfig';
import { retireArchive } from '@/wiki/lib/publicationStorage';
import { revalidateTag } from 'next/cache';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(request: Request) {
  const proof = request.headers.get('x-retire-proof') ?? '';
  const target = serving('document');
  if (!target || target.channel !== 'production' ||
      createHash('sha256').update(proof).digest('hex') !== '891ba21d830d0615fe82706c821366f3446ff062591a14627d4c14023d84bd4a')
    return new Response(null, { status: 404 });
  try {
    const [state] = await sql`
      SELECT archive_sha FROM rdwiki_publish.review_control_20261225 r
      JOIN rdwiki_publish.control c ON c.singleton AND c.wiki_enabled AND c.bucket=${target.bucket}
      WHERE c.target='production' AND r.singleton AND NOT r.enabled AND r.published_at IS NOT NULL`;
    if (!state) return new Response(null, { status: 409 });
    const result = await retireArchive(target, state.archive_sha);
    revalidateTag('wiki:review:20261225:visibility');
    return Response.json({result}, {headers:{'Cache-Control':'no-store'}});
  } catch (error) {
    return Response.json({error: (error as Error).name}, {status:503});
  }
}
