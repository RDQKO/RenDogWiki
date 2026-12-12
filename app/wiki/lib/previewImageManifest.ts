import 'server-only';

import { createHash } from 'node:crypto';
import { isManagedImageObjectKey, managedImageKey, type ImageManifest } from './imageReplacements';

const MAX_BYTES = 2 * 1024 * 1024;
const FIRST_RENDER_MS = 900;
const REUSE_MS = 10_000;
const MAX_AGE_ON_ERROR_MS = 60_000;

type PublishedManifest = { manifest: ImageManifest; etag: string };
let pending: { url: string; request: Promise<PublishedManifest> } | undefined;
let cached: { url: string; originEtag: string | null; snapshot: PublishedManifest; checkedAt: number } | undefined;

function manifestUrl(): URL | null {
  const value = process.env.IMAGE_MANIFEST_PREVIEW_URL?.trim();
  const environment = process.env.VERCEL_ENV;
  if (!value || (environment && environment !== 'preview')) return null;
  const url = URL.canParse(value) ? new URL(value) : null;
  const local = !environment && url?.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (environment !== 'preview' && !local) return null;
  const origin = new URL(process.env.NEXT_PUBLIC_CDN_BASE || 'https://d1y7k8qotewoph.cloudfront.net').origin;
  if (!url || url.username || url.password || url.search || url.hash || !url.pathname.endsWith('.json') ||
    (!local && (url.protocol !== 'https:' || url.origin !== origin ||
      !/^\/images\/_preview\/[a-zA-Z0-9._-]+\.json$/.test(url.pathname)))) {
    throw new Error('Expected a public JSON object under images/_preview/ on the image CDN.');
  }
  return url;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isPublicImageUrl(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('https://') &&
    !/[?#\\\u0000-\u001f]/.test(value) && !!managedImageKey(value);
}

export function parseManifest(raw: unknown): ImageManifest {
  if (!isRecord(raw) || !isRecord(raw.aliases) || !isRecord(raw.variants)) {
    throw new Error('Invalid published image manifest.');
  }
  const manifest: ImageManifest = { aliases: {}, variants: {} };
  for (const [key, target] of Object.entries(raw.aliases)) {
    if (!isManagedImageObjectKey(key) || !isPublicImageUrl(target)) {
      throw new Error('Invalid published image alias.');
    }
    manifest.aliases[key] = target;
  }
  for (const [key, styles] of Object.entries(raw.variants)) {
    if (!isManagedImageObjectKey(key) || !isRecord(styles)) {
      throw new Error('Invalid published image variants.');
    }
    const variant: ImageManifest['variants'][string] = {};
    for (const [style, target] of Object.entries(styles)) {
      if ((style !== 'vanilla' && style !== '3d') || !isPublicImageUrl(target)) {
        throw new Error('Invalid published image style.');
      }
      variant[style] = target;
    }
    manifest.variants[key] = variant;
  }
  return manifest;
}

async function loadManifest(url: URL): Promise<PublishedManifest> {
  const previous = cached?.url === url.href ? cached : undefined;
  const response = await fetch(url, {
    cache: 'no-store',
    headers: previous?.originEtag ? { 'If-None-Match': previous.originEtag } : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 304 && previous?.originEtag) {
    previous.checkedAt = Date.now();
    return previous.snapshot;
  }
  // Do not resurrect a removed object or a failed validation from the in-memory copy.
  if (response.status < 500 && response.status !== 429 && previous === cached) cached = undefined;
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    throw new Error('Published image manifest returned HTTP ' + response.status);
  }
  if (Number(response.headers.get('content-length')) > MAX_BYTES) {
    await response.body.cancel();
    throw new Error('Published image manifest exceeds the size limit.');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw new Error('Published image manifest exceeds the size limit.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const manifest = parseManifest(JSON.parse(Buffer.concat(chunks, size).toString('utf8')));
  const digest = createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
  const snapshot = { manifest, etag: '"' + digest + '"' };
  const originEtag = response.headers.get('etag');
  if (pending?.url === url.href) cached = { url: url.href, originEtag, snapshot, checkedAt: Date.now() };
  return snapshot;
}

async function refresh(url: URL): Promise<PublishedManifest> {
  if (pending?.url === url.href) return pending.request;
  const request = loadManifest(url);
  pending = { url: url.href, request };
  try {
    return await request;
  } finally {
    if (pending?.request === request) pending = undefined;
  }
}

/** The API always revalidates and propagates errors, including on forced client refresh. */
export async function getPreviewImageManifest(): Promise<PublishedManifest | null> {
  const url = manifestUrl();
  return url ? refresh(url) : null;
}

/** Limit the time a slow CDN can add to every page. Without an ETag the client retries on mount. */
export async function getInitialPreviewImageManifest(): Promise<(ImageManifest & { etag?: string }) | null> {
  const url = manifestUrl();
  if (!url) return null;
  const recent = (maxAge: number) =>
    cached?.url === url.href && Date.now() - cached.checkedAt < maxAge ? cached.snapshot : undefined;
  const fresh = recent(REUSE_MS);
  if (fresh) return { ...fresh.manifest, etag: fresh.etag };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const snapshot = await Promise.race([
      refresh(url),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), FIRST_RENDER_MS); }),
    ]);
    if (snapshot) return { ...snapshot.manifest, etag: snapshot.etag };
  } catch {
    console.error('[image:manifest] Preview CDN unavailable during initial render');
  } finally {
    clearTimeout(timer);
  }
  return recent(MAX_AGE_ON_ERROR_MS)?.manifest ?? { aliases: {}, variants: {} };
}
