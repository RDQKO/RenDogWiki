import { createHmac } from 'node:crypto';
import { sql } from '@/wiki/lib/db';

/** Opaque durable keys: no email addresses, reset tokens or IPs are stored. */
export function actionKey(scope: string, value: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  return createHmac('sha256', secret).update(`${scope}:${value}`).digest('hex');
}
export function requestAddress(req: Request): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0] ||
    req.headers.get('x-real-ip') ||
    'unknown'
  )
    .trim()
    .slice(0, 128);
}
export async function consumeActionLimit(
  key: string,
  maximum: number,
  seconds: number,
): Promise<number | null> {
  const rows =
    await sql`WITH expired AS (DELETE FROM auth_action_limits WHERE key_hash IN(SELECT key_hash FROM auth_action_limits WHERE window_start<NOW()-INTERVAL '2 days' AND key_hash<>${key} ORDER BY window_start LIMIT 32)) INSERT INTO auth_action_limits(key_hash,attempts,window_start) VALUES(${key},1,NOW())
    ON CONFLICT(key_hash) DO UPDATE SET
      attempts=CASE WHEN auth_action_limits.window_start<NOW()-make_interval(secs=>${seconds}) THEN 1 ELSE LEAST(auth_action_limits.attempts+1,${maximum + 1}) END,
      window_start=CASE WHEN auth_action_limits.window_start<NOW()-make_interval(secs=>${seconds}) THEN NOW() ELSE auth_action_limits.window_start END
    RETURNING attempts,GREATEST(1,CEIL(EXTRACT(EPOCH FROM window_start+make_interval(secs=>${seconds})-NOW())))::int AS retry_after`;
  return Number(rows[0].attempts) > maximum ? Number(rows[0].retry_after) : null;
}
