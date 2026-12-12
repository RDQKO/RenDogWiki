import 'server-only';
import { after } from 'next/server';
import { revalidateTag } from 'next/cache';
import { publicationTarget, publicationTag, type PublicationKind } from './publicationConfig';

let lastRecovery = 0;
const generations = { document: 0, images: 0, catalog: 0 };
export function pointerGeneration(kind: PublicationKind) { return generations[kind]; }
export function expirePointers(kind: PublicationKind) {
  generations[kind]++;
  revalidateTag(publicationTag(kind));
}

// A pending pointer can recover on later traffic even if the original invocation stopped.
// Only already queued items are eligible. SQL leases limit work across instances.
export function retryPendingPublication() {
  const target = publicationTarget();
  if (!target || Date.now() - lastRecovery < 30_000) return;
  lastRecovery = Date.now();
  deferDrain(target);
}

// Called only after a committed mutation. No extra SQL, AWS initialization or callback when off.
export function schedulePublication(...kinds: PublicationKind[]) {
  const target = publicationTarget();
  if (!target || (target.scope === 'images' && !kinds.includes('images'))) return;
  try {
    for (const kind of kinds) expirePointers(kind);
  } catch {
    console.error('[publication] failed to expire revision pointers');
  }
  deferDrain(target);
}

function deferDrain(target: NonNullable<ReturnType<typeof publicationTarget>>) {
  try {
    after(async () => {
      try {
        const { drainPublications } = await import('./publicationWorker');
        await drainPublications(target);
      } catch {
        console.error('[publication] pending jobs retained');
      }
    });
  } catch {
    console.error('[publication] deferred worker unavailable, changes retained');
  }
}
