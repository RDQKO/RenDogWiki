import { pathToFileURL } from 'node:url';
import postgres from 'postgres';

// Additive only. Existing accounts, documents and image folders keep their IDs.
export const wikiRevisionSchema = `
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS auth_version integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS public.document_revision_requests (
  id bigserial PRIMARY KEY,
  document_id integer REFERENCES public.documents(id) ON DELETE SET NULL,
  document_title text NOT NULL,
  requester_id integer REFERENCES public.users(id) ON DELETE SET NULL,
  client_request_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('error','outdated','missing','media','other')),
  section text NOT NULL DEFAULT '' CHECK (length(section) <= 200),
  description text NOT NULL CHECK (length(description) BETWEEN 10 AND 4000),
  suggestion text NOT NULL DEFAULT '' CHECK (length(suggestion) <= 4000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','reviewing','resolved','closed','cancelled')),
  response text NOT NULL DEFAULT '' CHECK (length(response) <= 3000),
  responder_id integer REFERENCES public.users(id) ON DELETE SET NULL,
  version integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(requester_id, client_request_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS revision_requests_open_unique ON public.document_revision_requests(requester_id,document_id)
  WHERE status IN ('pending','reviewing');
CREATE INDEX IF NOT EXISTS revision_requests_requester_idx ON public.document_revision_requests(requester_id,id DESC);
CREATE INDEX IF NOT EXISTS revision_requests_status_idx ON public.document_revision_requests(status,id DESC);
CREATE INDEX IF NOT EXISTS revision_requests_created_idx ON public.document_revision_requests(requester_id,created_at);
CREATE TABLE IF NOT EXISTS public.account_security_limits (
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action text NOT NULL,
  attempts integer NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_id,action)
);
ALTER TABLE public.document_revision_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_security_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.document_revision_requests,public.account_security_limits FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.document_revision_requests_id_seq FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public.document_revision_requests,public.account_security_limits FROM anon;
    REVOKE ALL ON SEQUENCE public.document_revision_requests_id_seq FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON public.document_revision_requests,public.account_security_limits FROM authenticated;
    REVOKE ALL ON SEQUENCE public.document_revision_requests_id_seq FROM authenticated;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS image_manager_folder_idx ON public.images(folder_id,id DESC);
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
    await db.begin((tx) => tx.unsafe(wikiRevisionSchema));
    console.log('Wiki revision workflow schema is ready.');
  } finally {
    await db.end();
  }
}
