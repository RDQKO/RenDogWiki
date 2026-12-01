import { NextResponse } from 'next/server';
import { requireRole } from '@/wiki/lib/requireRole';
import { boundedInteger, isPositiveId } from '@/wiki/lib/apiInput';
import { ImageUsageError, cachedImageUsagePage, readImageUsagePage } from '@/wiki/lib/imageUsage';
import { actionKey, consumeActionLimit } from '@/wiki/lib/actionRateLimit';
import { PRIVATE_HEADERS } from '@/wiki/lib/requestSecurity';
export const dynamic = 'force-dynamic';
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const reply = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
    NextResponse.json(data, { status, headers: { ...PRIVATE_HEADERS, ...extra } });
  try {
    const auth = await requireRole(['writer', 'admin']);
    if (!auth.ok) return reply({ error: '이미지 관리 권한이 필요합니다.' }, auth.status);
    const id = Number((await ctx.params).id);
    if (!isPositiveId(id)) return reply({ error: '잘못된 이미지 번호입니다.' }, 400);
    const limited = await consumeActionLimit(
      actionKey('image-usage', String(auth.user.id)),
      60,
      60,
    );
    if (limited)
      return reply({ error: '조회 요청이 많습니다. 잠시 후 다시 시도해주세요.' }, 429, {
        'Retry-After': String(limited),
      });
    const p = new URL(req.url).searchParams,
      limit = boundedInteger(p.get('limit'), 100, 1, 100),
      offset = boundedInteger(p.get('offset'), 0, 0, 10000);
    const result = await (p.get('fresh') === '1' ? readImageUsagePage : cachedImageUsagePage)(
      id,
      limit,
      offset,
    );
    return reply(result);
  } catch (error) {
    if (error instanceof ImageUsageError) return reply({ error: error.message }, error.status);
    console.error('[image:usage]', { code: (error as { code?: string })?.code || 'usage-failed' });
    return reply({ error: '사용처를 확인하지 못했습니다. 다시 시도해주세요.' }, 503);
  }
}
