// =============================================
// File: app/api/auth/me/route.ts
// (전체 코드)
// - GET: 로그인 여부/유저 정보 반환
// - DELETE: 회원 탈퇴
// - 개선:
//   1) JWT와 현재 DB 계정/역할을 함께 확인
//   2) 일시적인 DB 읽기 오류는 제한적으로 재시도
//   3) DB 확인 실패는 503으로 구분하며 역할을 guest로 바꾸지 않음
// =============================================

import { NextRequest, NextResponse } from 'next/server';
import { sql, runDbRead, isTransientDbError } from '@/wiki/lib/db';
import { getAuthUser } from '@/wiki/lib/auth';
import bcrypt from 'bcryptjs';
import { requireAuth } from '@/wiki/lib/requireRole';
import { jsonOriginError } from '@/wiki/lib/requestSecurity';
import { accountAttempt, clearSessionCookies } from '@/wiki/lib/accountSecurity';
import { transferContentOwnership } from '@/wiki/lib/contentOwnership';

type Role = 'guest' | 'writer' | 'admin';

const ROLE_COOKIE = 'rd_role';

function noStoreHeaders() {
  return {
    'Cache-Control': 'no-store',
    'X-App-Cache': 'OFF',
  };
}

function normalizeRole(v: unknown): Role {
  const s = String(v ?? '').toLowerCase();
  return s === 'admin' || s === 'writer' ? s : 'guest';
}

export const maxDuration = 15;

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthUser();

    if (!auth) {
      return NextResponse.json(
        {
          loggedIn: false,
          user: null,
          role: 'guest',
          roles: [],
          permissions: [],
        },
        { status: 200, headers: noStoreHeaders() },
      );
    }

    // The role cookie is a UI hint only. Always load the current account/role.
    try {
      const rows = await runDbRead(
        'auth:me',
        () => sql<
          {
            id: number;
            username: string;
            email: string;
            minecraft_name: string;
            role?: string | null;
            verified: boolean;
            auth_version?: number;
            created_at?: string;
          }[]
        >`
        SELECT id, username, email, minecraft_name, role, verified, auth_version, created_at
        FROM users
        WHERE id = ${auth.id}
        LIMIT 1
      `,
      );

      const row = rows?.[0];
      if (
        !row ||
        !row.verified ||
        Number(row.auth_version ?? 0) !== Number(auth.auth_version ?? 0)
      ) {
        const response = NextResponse.json(
          { loggedIn: false, user: null, role: 'guest', roles: [], permissions: [] },
          { headers: noStoreHeaders() },
        );
        response.cookies.delete('token');
        response.cookies.delete(ROLE_COOKIE);
        return response;
      }
      const role = normalizeRole(row.role);

      const res = NextResponse.json(
        {
          loggedIn: true,
          user: row
            ? {
                id: row.id,
                username: row.username,
                email: row.email,
                minecraft_name: row.minecraft_name,
                created_at: row.created_at,
                verified: row.verified,
                role,
              }
            : {
                ...auth,
                role,
              },
          role,
          roles: role === 'guest' ? [] : [role],
          permissions: role === 'guest' ? [] : [role],
          roleSource: 'db',
        },
        { status: 200, headers: noStoreHeaders() },
      );

      res.cookies.set(ROLE_COOKIE, role, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60, // 1시간
      });

      return res;
    } catch (err) {
      if (isTransientDbError(err)) {
        console.warn('[auth/me:GET] account lookup temporarily unavailable');
        return NextResponse.json(
          { error: '권한 정보를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.', degraded: true },
          { status: 503, headers: { ...noStoreHeaders(), 'Retry-After': '2' } },
        );
      }

      throw err;
    }
  } catch (err) {
    console.error('[auth/me:GET] unexpected error:', err);
    return NextResponse.json(
      { error: '사용자 정보를 불러오는 중 오류가 발생했습니다.' },
      { status: 500, headers: noStoreHeaders() },
    );
  }
}

export async function DELETE(req: NextRequest) {
  const invalid = jsonOriginError(req);
  if (invalid) return invalid;
  const reply = (error: string, status: number) =>
    NextResponse.json({ error }, { status, headers: noStoreHeaders() });
  try {
    const auth = await requireAuth();
    if (!auth.ok) return reply('로그인이 필요합니다.', auth.status);
    const body = await req.json().catch(() => null),
      password = typeof body?.password === 'string' ? body.password : '';
    if (!password || Buffer.byteLength(password, 'utf8') > 72 || body?.confirm !== true)
      return reply('현재 비밀번호와 탈퇴 안내를 확인해주세요.', 400);
    const limited = await accountAttempt(auth.user.id, 'delete');
    if (limited) return limited;
    const accounts =
      await sql`SELECT password_hash FROM users WHERE id=${auth.user.id} AND auth_version=${auth.user.auth_version ?? 0}`;
    if (!accounts.length || !(await bcrypt.compare(password, accounts[0].password_hash)))
      return reply('현재 비밀번호가 일치하지 않습니다.', 401);
    const deleted = await sql.begin(async (tx) => {
      const rows =
        await tx`SELECT id,minecraft_name FROM users WHERE id=${auth.user.id} AND auth_version=${auth.user.auth_version ?? 0} AND password_hash=${accounts[0].password_hash} FOR UPDATE`;
      if (!rows.length) return false;
      const id = rows[0].id;
      await transferContentOwnership(tx, String(rows[0].minecraft_name || ''), '탈퇴한 회원');
      await tx`UPDATE chat_messages SET reply_to_id=NULL WHERE reply_to_id IN(SELECT id FROM chat_messages WHERE user_id=${id})`;
      await tx`UPDATE chat_messages SET liked_by=array_remove(liked_by,${id}),disliked_by=array_remove(disliked_by,${id}) WHERE ${id}=ANY(liked_by) OR ${id}=ANY(disliked_by)`;
      await tx`DELETE FROM chat_messages WHERE user_id=${id}`;
      await tx`UPDATE activity_logs SET target_name='탈퇴한 회원',meta='{}'::jsonb WHERE target_type='user' AND target_id=${String(id)}`;
      await tx`DELETE FROM users WHERE id=${id}`;
      return true;
    });
    if (!deleted) return reply('계정 정보가 변경되었습니다. 다시 로그인 후 확인해주세요.', 409);
    const response = NextResponse.json(
      { message: '회원 탈퇴가 완료되었습니다.' },
      { headers: noStoreHeaders() },
    );
    clearSessionCookies(response);
    return response;
  } catch (error) {
    console.error('[auth/me:DELETE]', {
      code: (error as { code?: string })?.code || 'delete-failed',
    });
    return reply('회원 탈퇴를 완료하지 못했습니다. 잠시 후 다시 시도해주세요.', 503);
  }
}
