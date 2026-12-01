import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/wiki/lib/db';
import { requireAuth } from '@/wiki/lib/requireRole';
import { boundedInteger, escapeLike, isPositiveId } from '@/wiki/lib/apiInput';
import { isRevisionKind, isRevisionStatus } from '@/wiki/lib/revisionRequests';
import { jsonOriginError, PRIVATE_HEADERS } from '@/wiki/lib/requestSecurity';

export const dynamic = 'force-dynamic';
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: PRIVATE_HEADERS });

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth();
    if (!auth.ok) return reply({ error: '로그인이 필요합니다.' }, auth.status);
    const p = req.nextUrl.searchParams;
    const manage = p.get('scope') === 'manage';
    if (manage && !['writer', 'admin'].includes(auth.dbUser.role))
      return reply({ error: '요청 관리 권한이 없습니다.' }, 403);
    const status = p.get('status') || 'all';
    if (status !== 'all' && !isRevisionStatus(status))
      return reply({ error: '잘못된 상태입니다.' }, 400);
    const limit = boundedInteger(p.get('limit'), 20, 1, 50);
    const cursor = p.get('cursor') ? Number(p.get('cursor')) : null;
    if (cursor !== null && !isPositiveId(cursor))
      return reply({ error: '잘못된 페이지입니다.' }, 400);
    const q = (p.get('q') || '').trim().slice(0, 100);
    const owner = manage ? sql`TRUE` : sql`r.requester_id=${auth.user.id}`;
    const where = sql`${owner} AND ${status === 'all' ? sql`TRUE` : sql`r.status=${status}`}
      AND ${q ? sql`(r.document_title ILIKE ${'%' + escapeLike(q) + '%'} OR r.description ILIKE ${'%' + escapeLike(q) + '%'})` : sql`TRUE`}`;
    const items = await sql`
      SELECT r.id,r.document_id,r.document_title,d.path AS document_path,r.kind,r.section,
        left(r.description,180) AS description,r.status,r.version,r.created_at,r.updated_at,
        u.minecraft_name AS requester_name,r.response
      FROM document_revision_requests r LEFT JOIN documents d ON d.id=r.document_id
      LEFT JOIN users u ON u.id=r.requester_id
      WHERE ${where} AND ${cursor === null ? sql`TRUE` : sql`r.id<${cursor}`}
      ORDER BY r.id DESC LIMIT ${limit + 1}
    `;
    const counts =
      await sql`SELECT status,count(*)::int AS count FROM document_revision_requests r WHERE ${owner} GROUP BY status`;
    const hasMore = items.length > limit;
    const page = items.slice(0, limit);
    return reply({
      items: page,
      counts: Object.fromEntries(counts.map((r) => [r.status, r.count])),
      nextCursor: hasMore ? page[page.length - 1].id : null,
    });
  } catch (error) {
    console.error('[revision-requests:GET]', error);
    return reply({ error: '요청 목록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.' }, 503);
  }
}

export async function POST(req: NextRequest) {
  const originError = jsonOriginError(req);
  if (originError) return originError;
  try {
    const auth = await requireAuth();
    if (!auth.ok) return reply({ error: '로그인 후 수정 요청을 남겨주세요.' }, auth.status);
    const b = await req.json().catch(() => null);
    if (
      !isPositiveId(b?.documentId) ||
      !isRevisionKind(b?.kind) ||
      typeof b?.description !== 'string' ||
      typeof b?.clientRequestId !== 'string' ||
      !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(b.clientRequestId)
    )
      return reply({ error: '문서와 요청 유형을 확인해주세요.' }, 400);
    const description = b.description.trim();
    const section = typeof b.section === 'string' ? b.section.trim() : '';
    const suggestion = typeof b.suggestion === 'string' ? b.suggestion.trim() : '';
    if (
      description.length < 10 ||
      description.length > 4000 ||
      section.length > 200 ||
      suggestion.length > 4000
    )
      return reply(
        { error: '오류 내용은 10~4,000자, 위치는 200자, 수정 제안은 4,000자 이내로 입력해주세요.' },
        400,
      );
    const result = await sql.begin(async (tx) => {
      // Serializes retries, rate checks and duplicate detection for this account.
      const accounts =
        await tx`SELECT id,auth_version FROM users WHERE id=${auth.user.id} AND verified=TRUE FOR UPDATE`;
      if (
        !accounts.length ||
        Number(accounts[0].auth_version) !== Number(auth.user.auth_version ?? 0)
      )
        return { error: '로그인을 다시 해주세요.', code: 401 };
      const previous =
        await tx`SELECT id,document_id,kind,section,description,suggestion FROM document_revision_requests WHERE requester_id=${auth.user.id} AND client_request_id=${b.clientRequestId}`;
      if (previous.length) {
        const p = previous[0];
        if (
          Number(p.document_id) !== b.documentId ||
          p.kind !== b.kind ||
          p.section !== section ||
          p.description !== description ||
          p.suggestion !== suggestion
        )
          return {
            error: '이미 사용된 요청 번호입니다. 입력 내용을 다시 확인해주세요.',
            code: 409,
          };
        return { id: Number(p.id), replay: true };
      }
      const docs = await tx`SELECT title FROM documents WHERE id=${b.documentId}`;
      if (!docs.length) return { error: '문서를 찾을 수 없습니다.', code: 404 };
      const duplicate =
        await tx`SELECT id FROM document_revision_requests WHERE requester_id=${auth.user.id} AND document_id=${b.documentId} AND status IN ('pending','reviewing')`;
      if (duplicate.length)
        return {
          error: '이 문서에 아직 처리 중인 내 요청이 있습니다. 마이페이지에서 확인해주세요.',
          code: 409,
          existingId: Number(duplicate[0].id),
        };
      const count =
        await tx`SELECT count(*)::int AS n FROM document_revision_requests WHERE requester_id=${auth.user.id} AND created_at>NOW()-INTERVAL '1 hour'`;
      if (count[0].n >= 10)
        return {
          error: '한 시간에 최대 10건까지 요청할 수 있습니다. 잠시 후 다시 시도해주세요.',
          code: 429,
        };
      const inserted =
        await tx`INSERT INTO document_revision_requests(document_id,document_title,requester_id,client_request_id,kind,section,description,suggestion)
        VALUES(${b.documentId},${docs[0].title},${auth.user.id},${b.clientRequestId},${b.kind},${section},${description},${suggestion}) RETURNING id`;
      return { id: Number(inserted[0].id), replay: false };
    });
    return 'error' in result
      ? reply(result, result.code)
      : reply(result, result.replay ? 200 : 201);
  } catch (error) {
    console.error('[revision-requests:POST]', error);
    return reply(
      { error: '수정 요청을 접수하지 못했습니다. 입력 내용은 유지됩니다. 다시 시도해주세요.' },
      503,
    );
  }
}
