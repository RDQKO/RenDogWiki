-- Temporary, read-only copies of the 2026-12-25 pre-edit document bodies.
-- This schema is only accessed by the server. No public catalog or publication jobs.
create table rdwiki_publish.review_20261225 (
  document_id integer primary key references public.documents(id) on delete cascade,
  offset_bytes integer not null check (offset_bytes >= 0),
  body_gz bytea not null check (octet_length(body_gz) between 1 and 1500000),
  original_sha text not null check (original_sha ~ '^[a-f0-9]{64}$')
);
create table rdwiki_publish.review_control_20261225 (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  archive_sha text not null check (archive_sha ~ '^[a-f0-9]{64}$'),
  publish_hash text,
  published_at timestamptz,
  check (not enabled or published_at is not null)
);
alter table rdwiki_publish.review_20261225 enable row level security;
alter table rdwiki_publish.review_control_20261225 enable row level security;
revoke all on rdwiki_publish.review_20261225, rdwiki_publish.review_control_20261225
  from public, anon, authenticated, service_role;
