import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
export const accountRecoverySchema = `
CREATE TABLE IF NOT EXISTS public.account_recovery_tokens(
  user_id integer PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  auth_version integer NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.auth_action_limits(
  key_hash text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auth_action_limits_expiry_idx ON public.auth_action_limits(window_start);
ALTER TABLE public.account_recovery_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_action_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_recovery_tokens,public.auth_action_limits FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON public.account_recovery_tokens,public.auth_action_limits FROM anon; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON public.account_recovery_tokens,public.auth_action_limits FROM authenticated; END IF;
END $$;
`;
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(
    new URL(process.env.DATABASE_URL).hostname,
  );
  const db = postgres(process.env.DATABASE_URL, {
    max: 1,
    prepare: false,
    ssl: local && process.env.DB_SSL === 'disable' ? false : 'require',
  });
  try {
    await db.begin((tx) => tx.unsafe(accountRecoverySchema));
    console.log('Account recovery schema ready.');
  } finally {
    await db.end();
  }
}
