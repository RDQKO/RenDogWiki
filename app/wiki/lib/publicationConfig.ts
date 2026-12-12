import 'server-only';

export type PublicationKind = 'images' | 'document' | 'catalog';
export type PublicationTarget = {
  channel: 'preview' | 'production';
  bucket: string;
  scope: 'images' | 'wiki';
  mode: 'publish' | 'serve';
};

// Both an explicit environment and a matching marker in the *database* are required.
// The existing CloudFront/media bucket must never contain document snapshots.
export function publicationTarget(): PublicationTarget | null {
  const channel = process.env.WIKI_SNAPSHOT_TARGET;
  const mode = process.env.WIKI_SNAPSHOT_MODE;
  const bucket = process.env.WIKI_SNAPSHOT_BUCKET?.trim();
  if ((channel !== 'preview' && channel !== 'production') || channel !== process.env.VERCEL_ENV ||
      (mode !== 'publish' && mode !== 'serve') || !bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
      !process.env.WIKI_SNAPSHOT_ACCESS_KEY_ID || !process.env.WIKI_SNAPSHOT_SECRET_ACCESS_KEY ||
      !(process.env.WIKI_SNAPSHOT_REGION || process.env.AWS_REGION) ||
      bucket === process.env.S3_BUCKET_NAME || bucket === 'rdwiki' || bucket === 'rendog-wiki-images') return null;
  return { channel, bucket, mode, scope: process.env.WIKI_SNAPSHOT_SCOPE === 'wiki' ? 'wiki' : 'images' };
}

export function serving(kind: PublicationKind) {
  const target = publicationTarget();
  return target?.mode === 'serve' && (kind === 'images' || target.scope === 'wiki') ? target : null;
}

export function validPublicationPart(kind: string, part: number): kind is PublicationKind {
  return Number.isSafeInteger(part) && (
    (kind === 'images' && part >= 0 && part < 8) ||
    (kind === 'catalog' && part === 0) ||
    (kind === 'document' && part > 0 && part <= 2147483647)
  );
}

export const publicationTag = (kind: PublicationKind) => 'wiki:release:v1:' + kind;
