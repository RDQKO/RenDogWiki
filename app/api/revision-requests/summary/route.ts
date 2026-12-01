import { NextResponse } from 'next/server';
import { sql } from '@/wiki/lib/db';
import { requireRole } from '@/wiki/lib/requireRole';
import { PRIVATE_HEADERS } from '@/wiki/lib/requestSecurity';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const auth = await requireRole(['writer', 'admin']);
    if (!auth.ok)
      return NextResponse.json(
        { error: '요청 관리 권한이 필요합니다.' },
        { status: auth.status, headers: PRIVATE_HEADERS },
      );
    const rows =
      await sql`SELECT count(*)::int AS pending FROM document_revision_requests WHERE status IN ('pending','reviewing')`;
    return NextResponse.json({ pending: Number(rows[0].pending) }, { headers: PRIVATE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: '요청 수를 확인하지 못했습니다.' },
      { status: 503, headers: PRIVATE_HEADERS },
    );
  }
}
