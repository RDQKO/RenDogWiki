import 'server-only';

import { createHash } from 'node:crypto';
import { isManagedImageObjectKey, managedImageKey, type ImageManifest } from './imageReplacements';

const MAX_BYTES = 2 * 1024 * 1024;

type PublishedManifest = { manifest: ImageManifest; etag: string };
let pending: Promise<PublishedManifest> | undefined;
let cached: { url: string; originEtag: string; snapshot: PublishedManifest } | undefined;

function manifestUrl(): URL | null {
  const value = process.env.IMAGE_MANIFEST_PREVIEW_URL?.trim();
  const environment = process.env.VERCEL_ENV;
  if (!value || (environment && environment !== 'preview')) return null;
  const url = URL.canParse(value) ? new URL(value) : null;
  const local = !environment && url?.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (environment !== 'preview' && !local) return null;
  if (!url || (!local && url.protocol !== 'https:') || url.username || url.password ||
    url.search || url.hash || !url.pathname.endsWith('.json')) {
    throw new Error('IMAGE_MANIFEST_PREVIEW_URL must point to a public JSON object.');
  }
  return url;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isPublicImageUrl(value: unknown): value is string {
  return typeof value === 'string' && !!managedImageKey(value) && !/[?#]/.test(value);
}

function parseManifest(raw: unknown): ImageManifest {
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
    headers: previous ? { 'If-None-Match': previous.originEtag } : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
  });
  if (response.status === 304 && previous) return previous.snapshot;
  if (!response.ok || !response.body) {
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
  cached = originEtag ? { url: url.href, originEtag, snapshot } : undefined;
  return snapshot;
}

export async function getPreviewImageManifest(): Promise<PublishedManifest | null> {
  const url = manifestUrl();
  if (!url) return null;
  if (pending) return pending;
  const request = loadManifest(url);
  pending = request;
  try {
    return await request;
  } finally {
    if (pending === request) pending = undefined;
  }
}
