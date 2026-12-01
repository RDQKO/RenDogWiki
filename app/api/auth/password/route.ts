import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { sql } from '@/wiki/lib/db';
import { requireAuth } from '@/wiki/lib/requireRole';
import { accountAttempt, setSessionCookie } from '@/wiki/lib/accountSecurity';
import { jsonOriginError, PRIVATE_HEADERS } from '@/wiki/lib/requestSecurity';

export async function PUT(req: NextRequest) {
  const invalidOrigin = jsonOriginError(req);
  if (invalidOrigin) return invalidOrigin;
  const reply = (error: string, status: number) =>
    NextResponse.json({ error }, { status, headers: PRIVATE_HEADERS });
  try {
    const auth = await requireAuth();
    if (!auth.ok) return reply('로그인을 다시 해주세요.', auth.status);
    const b = await req.json().catch(() => null);
    const currentPassword = typeof b?.currentPassword === 'string' ? b.currentPassword : '';
    const newPassword = typeof b?.newPassword === 'string' ? b.newPassword : '';
    if (
      !currentPassword ||
      Buffer.byteLength(currentPassword, 'utf8') > 72 ||
      newPassword.length < 8 ||
      Buffer.byteLength(newPassword, 'utf8') > 72
    )
      return reply(
        '현재 비밀번호를 확인하고, 새 비밀번호는 8자 이상·72바이트 이내로 입력해주세요.',
        400,
      );
    if (currentPassword === newPassword)
      return reply('새 비밀번호가 현재 비밀번호와 같습니다.', 400);
    const limited = await accountAttempt(auth.user.id, 'password');
    if (limited) return limited;
    const rows =
      await sql`SELECT password_hash FROM users WHERE id=${auth.user.id} AND auth_version=${auth.user.auth_version ?? 0}`;
    if (!rows.length || !(await bcrypt.compare(currentPassword, rows[0].password_hash)))
      return reply('현재 비밀번호가 일치하지 않습니다.', 401);
    const hashed = await bcrypt.hash(newPassword, 10);
    const changed = await sql`UPDATE users SET password_hash=${hashed},auth_version=auth_version+1
      WHERE id=${auth.user.id} AND password_hash=${rows[0].password_hash} AND auth_version=${auth.user.auth_version ?? 0} RETURNING auth_version`;
    if (!changed.length) return reply('계정 정보가 변경되었습니다. 다시 로그인해주세요.', 409);
    const response = NextResponse.json(
      { message: '비밀번호를 변경했습니다. 다른 기기의 로그인은 해제됩니다.' },
      { headers: PRIVATE_HEADERS },
    );
    setSessionCookie(response, { ...auth.user, auth_version: Number(changed[0].auth_version) });
    return response;
  } catch (error) {
    console.error('[auth/password:PUT]', error);
    return reply('비밀번호 변경 중 오류가 발생했습니다.', 503);
  }
}
