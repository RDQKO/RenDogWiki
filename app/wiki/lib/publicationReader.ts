import 'server-only';
import { unstable_cache } from 'next/cache';
import { pointerGeneration, retryPendingPublication } from './publicationSchedule';
import { sql } from './db';
import { publicationTag, serving, type PublicationKind, type PublicationTarget } from './publicationConfig';
import { readPublication, type PublicationKey } from './publicationStorage';

type Reference = PublicationKey & { digest: string | null };
const inFlight = new Map<string, Promise<unknown>>();

function sharedLoad<T>(key: string, load: () => Promise<T>): Promise<T> {
  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;
  const task = load().finally(() => { if (inFlight.get(key) === task) inFlight.delete(key); });
  inFlight.set(key, task);
  return task;
}

// Only small revision pointers cross the database connection on a version-cache miss.
// One query covers all image parts. Document pointers are keyed by document ID.
async function references(target: PublicationTarget, kind: PublicationKind, part: number) {
  const key = ['release-pointers-v1', target.channel, target.bucket, kind, String(part)];
  const read = async () => {
    const items = await sql<Reference[]>`
      SELECT j.kind, j.part, j.version::text,
        CASE WHEN j.published = j.version THEN j.digest END AS digest
      FROM rdwiki_publish.jobs j JOIN rdwiki_publish.control c ON c.singleton
      WHERE c.target = ${target.channel} AND c.bucket = ${target.bucket}
        AND (j.kind='images' OR c.wiki_enabled) AND j.kind = ${kind} AND (${part}::int = -1 OR j.part = ${part})
      ORDER BY j.part`;
    return { items: Array.from(items), checked: Date.now() };
  };
  const result = await sharedLoad(key.join(':') + ':' + pointerGeneration(kind), unstable_cache(read, key, {
    revalidate: 300, tags: [publicationTag(kind)],
  }));
  // An out-of-band edit or failed tag invalidation must not keep stale pointers alive forever.
  return Date.now() - result.checked > 330_000 ? (await read()).items : result.items;
}

async function resolvePart<T>(target: PublicationTarget, ref: Reference, fallback: () => Promise<T>) {
  if (!ref.digest) retryPendingPublication();
  const key = ['release-object-v1', target.channel, target.bucket, ref.kind, String(ref.part), ref.version];
  return sharedLoad(key.join(':') + ':' + ref.digest, async () => {
    if (ref.digest) {
      const digest = ref.digest;
      try {
        const value = await unstable_cache(
          async () => await readPublication(target, ref, digest) as T,
          [...key, digest], { revalidate: 3600, tags: [publicationTag(ref.kind) + ':' + ref.part] },
        )();
        return { value, fromSnapshot: true };
      } catch {
        console.error('[publication] object unavailable', ref.kind, ref.part);
      }
    }
    // Keep missing/corrupt snapshots from amplifying database traffic or losing a committed edit.
    const value = await unstable_cache(fallback, [...key, 'source'], {
      revalidate: 30, tags: [publicationTag(ref.kind) + ':' + ref.part],
    })();
    return { value, fromSnapshot: false };
  });
}

export async function publishedValue<T>(
  kind: 'document' | 'catalog', part: number, fallback: () => Promise<T>,
): Promise<T> {
  const target = serving(kind);
  if (!target) return fallback();
  let ref: Reference | undefined;
  try {
    [ref] = await references(target, kind, part);
  } catch {
    console.error('[publication] version unavailable', kind, part);
  }
  return ref ? (await resolvePart(target, ref, fallback)).value : fallback();
}

export async function publishedImageParts<T>(fallback: (part: number) => Promise<T>) {
  const target = serving('images');
  if (!target) throw new Error('Image publications are disabled');
  const refs = await references(target, 'images', -1);
  if (refs.length !== 8 || refs.some((ref, i) => ref.part !== i)) throw new Error('Incomplete image publication');
  const results = await Promise.all(refs.map(ref => resolvePart(target, ref, () => fallback(ref.part))));
  return { parts: results.map(row => row.value), fromSnapshot: results.every(row => row.fromSnapshot) };
}
