import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { sql } from '@/wiki/lib/db';
import { jsonOriginError, PRIVATE_HEADERS } from '@/wiki/lib/requestSecurity';
import { actionKey, consumeActionLimit, requestAddress } from '@/wiki/lib/actionRateLimit';
import { clearSessionCookies } from '@/wiki/lib/accountSecurity';
export async function POST(req: NextRequest) {
  const invalid = jsonOriginError(req);
  if (invalid) return invalid;
  const reply = (error: string, status: number) =>
    NextResponse.json({ error }, { status, headers: PRIVATE_HEADERS });
  try {
    const b = await req.json().catch(() => null);
    if (
      typeof b?.token !== 'string' ||
      !/^[-_A-Za-z0-9]{43}$/.test(b.token) ||
      typeof b?.newPassword !== 'string' ||
      b.newPassword.length < 8 ||
      Buffer.byteLength(b.newPassword, 'utf8') > 72
    )
      return reply(
        '재설정 링크와 비밀번호를 확인해주세요. 비밀번호는 8자 이상·72바이트 이내여야 합니다.',
        400,
      );
    const limited = await consumeActionLimit(actionKey('reset-ip', requestAddress(req)), 20, 900);
    if (limited)
      return NextResponse.json(
        { error: '요청이 많습니다. 잠시 후 다시 시도해주세요.' },
        { status: 429, headers: { ...PRIVATE_HEADERS, 'Retry-After': String(limited) } },
      );
    const tokenHash = createHash('sha256').update(b.token).digest('hex');
    const result = await sql.begin(async (tx) => {
      const rows =
        await tx`SELECT u.id FROM account_recovery_tokens t JOIN users u ON u.id=t.user_id WHERE t.token_hash=${tokenHash} AND t.expires_at>NOW() AND t.auth_version=u.auth_version AND u.verified=TRUE FOR UPDATE OF t,u`;
      if (!rows.length) return false;
      const passwordHash = await bcrypt.hash(b.newPassword, 10);
      await tx`UPDATE users SET password_hash=${passwordHash},auth_version=auth_version+1 WHERE id=${rows[0].id}`;
      await tx`DELETE FROM account_recovery_tokens WHERE user_id=${rows[0].id}`;
      return true;
    });
    if (!result)
      return reply('만료되었거나 이미 사용한 링크입니다. 비밀번호 찾기를 다시 요청해주세요.', 410);
    const response = NextResponse.json(
      { message: '비밀번호를 재설정했습니다. 새 비밀번호로 로그인해주세요.' },
      { headers: PRIVATE_HEADERS },
    );
    clearSessionCookies(response);
    return response;
  } catch (error) {
    console.error('[auth/reset-password]', {
      code: (error as { code?: string })?.code || 'reset-failed',
    });
    return reply('비밀번호를 재설정하지 못했습니다. 다시 시도해주세요.', 503);
  }
}
