import { NextRequest, NextResponse, after } from 'next/server';
import { randomBytes, createHash } from 'node:crypto';
import { sql } from '@/wiki/lib/db';
import { jsonOriginError, PRIVATE_HEADERS } from '@/wiki/lib/requestSecurity';
import { actionKey, consumeActionLimit, requestAddress } from '@/wiki/lib/actionRateLimit';
import { recoveryMailReady, sendAccountRecoveryMail } from '@/wiki/lib/accountRecoveryMail';
export const maxDuration = 30;
export async function POST(req: NextRequest) {
  const invalid = jsonOriginError(req);
  if (invalid) return invalid;
  const reply = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
    NextResponse.json(data, { status, headers: { ...PRIVATE_HEADERS, ...extra } });
  try {
    const body = await req.json().catch(() => null),
      kind = body?.kind;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    if (
      !['username', 'password'].includes(kind) ||
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      (kind === 'password' && (!username || username.length > 64))
    )
      return reply({ error: '가입한 이메일과 아이디를 확인해주세요.' }, 400);
    if (!recoveryMailReady())
      return reply({ error: '메일 발송을 준비하지 못했습니다. 잠시 후 다시 시도해주세요.' }, 503);
    const ipLimit = await consumeActionLimit(
      actionKey('recovery-ip', requestAddress(req)),
      10,
      1800,
    );
    const emailLimit = await consumeActionLimit(actionKey('recovery-email', email), 3, 3600);
    if (ipLimit || emailLimit)
      return reply({ error: '요청이 많습니다. 잠시 후 다시 시도해주세요.' }, 429, {
        'Retry-After': String(Math.max(ipLimit || 0, emailLimit || 0)),
      });
    // The account lookup and mail delivery both run after the same generic response.
    after(async () => {
      try {
        const rows =
          await sql`SELECT id,email,username,auth_version FROM users WHERE verified=TRUE AND lower(email)=${email} AND ${kind === 'password' ? sql`username=${username}` : sql`TRUE`} ORDER BY id LIMIT 5`;
        if (!rows.length) return;
        if (kind === 'username') {
          await sendAccountRecoveryMail(rows[0].email, {
            kind: 'username',
            usernames: rows.map((row) => String(row.username)),
          });
          return;
        }
        const user = rows[0],
          token = randomBytes(32).toString('base64url'),
          hash = createHash('sha256').update(token).digest('hex');
        await sql`INSERT INTO account_recovery_tokens(user_id,token_hash,auth_version,expires_at) VALUES(${user.id},${hash},${user.auth_version},NOW()+INTERVAL '20 minutes') ON CONFLICT(user_id) DO UPDATE SET token_hash=EXCLUDED.token_hash,auth_version=EXCLUDED.auth_version,expires_at=EXCLUDED.expires_at,created_at=NOW()`;
        await sendAccountRecoveryMail(user.email, { kind: 'password', token });
      } catch (error) {
        console.error('[auth/recovery:delivery]', {
          code: (error as { code?: string })?.code || 'delivery-failed',
        });
      }
    });
    return reply({
      message:
        '가입 정보가 일치하면 이메일로 안내를 보내드립니다. 받은편지함과 스팸함을 확인해주세요.',
    });
  } catch (error) {
    console.error('[auth/recovery]', {
      code: (error as { code?: string })?.code || 'request-failed',
    });
    return reply({ error: '요청하지 못했습니다. 잠시 후 다시 시도해주세요.' }, 503);
  }
}
