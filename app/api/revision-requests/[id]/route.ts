import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/wiki/lib/db';
import { requireAuth } from '@/wiki/lib/requireRole';
import { isPositiveId } from '@/wiki/lib/apiInput';
import { canTransitionRevision, isRevisionStatus } from '@/wiki/lib/revisionRequests';
import { jsonOriginError, PRIVATE_HEADERS } from '@/wiki/lib/requestSecurity';

export const dynamic = 'force-dynamic';
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: PRIVATE_HEADERS });
type Context = { params: Promise<{ id: string }> };
export async function GET(_req: NextRequest, ctx: Context) {
  try {
    const auth = await requireAuth();
    if (!auth.ok) return reply({ error: '로그인이 필요합니다.' }, auth.status);
    const id = Number((await ctx.params).id);
    if (!isPositiveId(id)) return reply({ error: '잘못된 요청입니다.' }, 400);
    const staff = ['writer', 'admin'].includes(auth.dbUser.role);
    const rows =
      await sql`SELECT r.id,r.document_id,r.document_title,d.path AS document_path,r.kind,r.section,r.description,r.suggestion,
      r.status,r.response,r.version,r.created_at,r.updated_at,u.minecraft_name AS requester_name,a.minecraft_name AS responder_name
      FROM document_revision_requests r LEFT JOIN documents d ON d.id=r.document_id
      LEFT JOIN users u ON u.id=r.requester_id LEFT JOIN users a ON a.id=r.responder_id
      WHERE r.id=${id} AND ${staff ? sql`TRUE` : sql`r.requester_id=${auth.user.id}`} LIMIT 1`;
    return rows.length ? reply(rows[0]) : reply({ error: '요청을 찾을 수 없습니다.' }, 404);
  } catch (error) {
    console.error('[revision-request:GET]', error);
    return reply({ error: '요청 내용을 불러오지 못했습니다.' }, 503);
  }
}
export async function PATCH(req: NextRequest, ctx: Context) {
  const originError = jsonOriginError(req);
  if (originError) return originError;
  try {
    const auth = await requireAuth();
    if (!auth.ok) return reply({ error: '로그인이 필요합니다.' }, auth.status);
    const id = Number((await ctx.params).id),
      b = await req.json().catch(() => null);
    if (!isPositiveId(id) || !Number.isSafeInteger(b?.expectedVersion) || b.expectedVersion < 0)
      return reply({ error: '요청을 다시 열어 확인해주세요.' }, 400);
    const staff = ['writer', 'admin'].includes(auth.dbUser.role);
    const result = await sql.begin(async (tx) => {
      const rows =
        await tx`SELECT requester_id,status,version FROM document_revision_requests WHERE id=${id} FOR UPDATE`;
      const row = rows[0];
      if (!row || (!staff && row.requester_id !== auth.user.id))
        return { error: '요청을 찾을 수 없습니다.', code: 404 };
      if (row.version !== b.expectedVersion)
        return { error: '다른 변경이 먼저 반영되었습니다. 요청을 다시 열어주세요.', code: 409 };
      if (b.action === 'withdraw') {
        if (row.requester_id !== auth.user.id || row.status !== 'pending')
          return { error: '본인이 접수한 검토 전 요청만 취소할 수 있습니다.', code: 403 };
        await tx`UPDATE document_revision_requests SET status='cancelled',version=version+1,updated_at=NOW() WHERE id=${id}`;
      } else {
        if (!staff) return { error: '요청 관리 권한이 없습니다.', code: 403 };
        const response = typeof b.response === 'string' ? b.response.trim() : '';
        if (
          !isRevisionStatus(b.status) ||
          b.status === 'cancelled' ||
          !canTransitionRevision(row.status, b.status) ||
          response.length > 3000
        )
          return { error: '변경할 상태와 답변을 확인해주세요.', code: 400 };
        if (['resolved', 'closed'].includes(b.status) && !response)
          return { error: '처리 결과나 종료 이유를 작성해주세요.', code: 400 };
        await tx`UPDATE document_revision_requests SET status=${b.status},response=${response},responder_id=${auth.user.id},version=version+1,updated_at=NOW() WHERE id=${id}`;
      }
      return { success: true };
    });
    return 'error' in result ? reply(result, result.code) : reply(result);
  } catch (error) {
    if ((error as { code?: string })?.code === '23505')
      return reply({ error: '이 문서에 이미 처리 중인 요청이 있어 다시 열 수 없습니다.' }, 409);
    console.error('[revision-request:PATCH]', error);
    return reply({ error: '처리 결과를 저장하지 못했습니다. 다시 확인해주세요.' }, 503);
  }
}
