import 'server-only';
import { revalidateTag } from 'next/cache';
import { sql } from './db';
import { getDocumentByIdFresh } from './documentCache';
import { publicationTag, type PublicationKind, type PublicationTarget } from './publicationConfig';
import { readCatalog, readImagePart } from './publicationSources';
import { expirePointers } from './publicationSchedule';
import { type PublicationKey, verifyPublicationBucket, writePublication } from './publicationStorage';

// Only the application owner can bind a database to one environment. A copied Preview
// variable cannot enable a worker on a Production database or a shared media bucket.
export async function assertPublicationTarget(target: PublicationTarget) {
  const [match] = await sql`
    SELECT target FROM rdwiki_publish.control WHERE singleton AND target=${target.channel}
      AND bucket=${target.bucket} AND (wiki_enabled OR ${target.scope === 'images'})`;
  if (!match) throw new Error('Publication target mismatch');
}

export async function publicationStatus(target: PublicationTarget) {
  await assertPublicationTarget(target);
  return sql`
    SELECT kind, count(*)::int AS total,
      count(*) FILTER (WHERE published <> version)::int AS pending,
      count(*) FILTER (WHERE attempts>0 AND published <> version)::int AS retrying,
      max(published_at) AS last_success, min(changed_at) FILTER (WHERE published <> version) AS oldest_pending
    FROM rdwiki_publish.jobs
    WHERE kind='images' OR ${target.scope === 'wiki'} GROUP BY kind ORDER BY kind`;
}

export async function rebuildPart(target: PublicationTarget, kind: PublicationKind, part: number) {
  const updated = await sql`
    UPDATE rdwiki_publish.jobs SET version=version+1, attempts=0, retry_at=now(), changed_at=clock_timestamp()
    WHERE kind=${kind} AND part=${part} AND (kind='images' OR ${target.scope === 'wiki'})
      AND EXISTS (SELECT FROM rdwiki_publish.control WHERE singleton AND target=${target.channel}
        AND bucket=${target.bucket} AND (wiki_enabled OR ${kind === 'images'}))
    RETURNING part`;
  if (!updated.length) throw new Error('Unknown publication');
  expirePointers(kind);
}

async function publish(target: PublicationTarget, job: PublicationKey) {
  const payload = job.kind === 'images' ? await readImagePart(job.part)
    : job.kind === 'catalog' ? await readCatalog() : await getDocumentByIdFresh(job.part);
  // A missing document publishes null, retiring its old body at the same private key.
  const digest = await writePublication(target, job, payload);
  const result = await sql`
    UPDATE rdwiki_publish.jobs SET published=version, published_at=clock_timestamp(), digest=${digest}, attempts=0
    WHERE kind=${job.kind} AND part=${job.part} AND version=${job.version}::bigint AND published<>version
    RETURNING part`;
  return result.length === 1;
}

// Claim with a short lease, then release all database locks before calling AWS.
// A crash, a lost PUT acknowledgement or a failed UPDATE leaves a retryable job.
export async function drainPublications(target: PublicationTarget, limit = 8) {
  await assertPublicationTarget(target);
  const jobs = await sql<PublicationKey[]>`
    WITH batch AS (
      SELECT kind,part FROM rdwiki_publish.jobs
      WHERE version<>published AND retry_at<=now() AND (kind='images' OR ${target.scope === 'wiki'})
      ORDER BY retry_at,changed_at,kind,part LIMIT ${limit} FOR UPDATE SKIP LOCKED
    )
    UPDATE rdwiki_publish.jobs j SET retry_at=now()+interval '60 seconds'
    FROM batch b WHERE (j.kind,j.part)=(b.kind,b.part)
    RETURNING j.kind,j.part,j.version::text`;
  const checked = jobs.length === 0 || await verifyPublicationBucket(target).then(() => true, () => false);
  const touched = new Set<PublicationKind>();
  const changed: PublicationKey[] = [];
  let published = 0, failed = 0, cursor = 0;
  async function worker() {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      try {
        if (!checked) throw new Error('Unverified destination');
        if (await publish(target, job)) { published++; touched.add(job.kind); changed.push(job); }
      } catch {
        failed++;
        console.error('[publication] pending retry', job.kind, job.part);
        await sql`
          UPDATE rdwiki_publish.jobs SET attempts=attempts+1,
            retry_at=now()+make_interval(secs=>least(900, 5*(1 << least(attempts,8))))
          WHERE kind=${job.kind} AND part=${job.part} AND version=${job.version}::bigint AND published<>version`;
      }
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  for (const kind of touched) expirePointers(kind);
  for (const job of changed) revalidateTag(publicationTag(job.kind) + ':' + job.part);
  return { claimed: jobs.length, published, failed, superseded: jobs.length - published - failed };
}
