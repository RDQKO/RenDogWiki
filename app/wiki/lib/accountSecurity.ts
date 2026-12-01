import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { sql } from '@/wiki/lib/db';
import type { AuthUser } from '@/wiki/lib/auth';
import { PRIVATE_HEADERS } from './requestSecurity';

/** Persistent account-level limit also works across serverless instances. */
export async function accountAttempt(
  userId: number,
  action: 'password' | 'logout-all' | 'rename' | 'delete',
) {
  const rows = await sql`
    INSERT INTO account_security_limits(user_id,action) VALUES(${userId},${action})
    ON CONFLICT(user_id,action) DO UPDATE SET
      attempts=CASE WHEN account_security_limits.window_start<NOW()-INTERVAL '15 minutes' THEN 1 ELSE LEAST(account_security_limits.attempts+1,11) END,
      window_start=CASE WHEN account_security_limits.window_start<NOW()-INTERVAL '15 minutes' THEN NOW() ELSE account_security_limits.window_start END
    RETURNING attempts, GREATEST(1,CEIL(EXTRACT(EPOCH FROM window_start+INTERVAL '15 minutes'-NOW())))::int AS retry_after
  `;
  return Number(rows[0].attempts) > 10
    ? NextResponse.json(
        { error: '시도가 많습니다. 잠시 후 다시 시도해주세요.' },
        {
          status: 429,
          headers: { ...PRIVATE_HEADERS, 'Retry-After': String(rows[0].retry_after) },
        },
      )
    : null;
}

export function setSessionCookie(response: NextResponse, user: AuthUser) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  const token = jwt.sign(
    {
      id: user.id,
      username: user.username,
      email: user.email,
      minecraft_name: user.minecraft_name,
      auth_version: user.auth_version ?? 0,
    },
    secret,
    { expiresIn: '7d' },
  );
  response.cookies.set('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookies(response: NextResponse) {
  for (const name of ['token', 'rd_role'])
    response.cookies.set(name, '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
      expires: new Date(0),
    });
}
