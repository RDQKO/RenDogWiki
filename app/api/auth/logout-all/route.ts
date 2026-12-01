import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/wiki/lib/db';
import bcrypt from 'bcryptjs';
import { requireAuth } from '@/wiki/lib/requireRole';
import { accountAttempt, clearSessionCookies } from '@/wiki/lib/accountSecurity';
import { jsonOriginError, PRIVATE_HEADERS } from '@/wiki/lib/requestSecurity';

export async function POST(req: NextRequest) {
  const originError = jsonOriginError(req);
  if (originError) return originError;
  const reply = (error: string, status: number) =>
    NextResponse.json({ error }, { status, headers: PRIVATE_HEADERS });
  try {
    const auth = await requireAuth();
    if (!auth.ok) return reply('로그인이 필요합니다.', auth.status);
    const b = await req.json().catch(() => null);
    if (
      typeof b?.currentPassword !== 'string' ||
      !b.currentPassword ||
      Buffer.byteLength(b.currentPassword, 'utf8') > 72
    )
      return reply('현재 비밀번호를 입력해주세요.', 400);
    const limited = await accountAttempt(auth.user.id, 'logout-all');
    if (limited) return limited;
    const rows =
      await sql`SELECT password_hash FROM users WHERE id=${auth.user.id} AND auth_version=${auth.user.auth_version ?? 0}`;
    if (!rows.length || !(await bcrypt.compare(b.currentPassword, rows[0].password_hash)))
      return reply('현재 비밀번호가 일치하지 않습니다.', 401);
    const changed =
      await sql`UPDATE users SET auth_version=auth_version+1 WHERE id=${auth.user.id} AND auth_version=${auth.user.auth_version ?? 0} AND password_hash=${rows[0].password_hash} RETURNING id`;
    if (!changed.length) return reply('계정 정보가 변경되었습니다. 다시 로그인해주세요.', 409);
    const response = NextResponse.json(
      { message: '모든 기기에서 로그아웃했습니다.' },
      { headers: PRIVATE_HEADERS },
    );
    clearSessionCookies(response);
    return response;
  } catch (error) {
    console.error('[auth/logout-all]', error);
    return reply('로그아웃하지 못했습니다. 잠시 후 다시 시도해주세요.', 503);
  }
}
