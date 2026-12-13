import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/wiki/lib/requireRole';
import { publicationTarget, validPublicationPart } from '@/wiki/lib/publicationConfig';
import { drainPublications, publicationStatus, rebuildPart } from '@/wiki/lib/publicationWorker';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function handle(request?: NextRequest) {
  const target = publicationTarget();
  if (!target) return json({ error: 'Disabled' }, 404);
  try {
    const gate = await requireRole(['admin']);
    if (!gate.ok) return json({ error: gate.error }, gate.status);
    if (!request) return json({ mode: target.mode, status: await publicationStatus(target) });
    if (request.headers.get('origin') !== request.nextUrl.origin ||
        request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
      return json({ error: 'Invalid origin or type' }, 403);
    }
    const body = await request.json().catch(() => null);
    if (body?.action === 'rebuild' && validPublicationPart(body.kind, body.part)) {
      await rebuildPart(target, body.kind, body.part);
    } else if (body?.action !== 'drain') return json({ error: 'Invalid action' }, 400);
    const result = await drainPublications(target, 12);
    return json({ result, status: await publicationStatus(target) }, result.failed ? 503 : 200);
  } catch {
    return json({ error: 'Publication unavailable' }, 503);
  }
}
export async function GET() { return handle(); }
export async function POST(request: NextRequest) { return handle(request); }
