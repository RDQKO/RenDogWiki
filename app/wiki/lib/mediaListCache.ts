import { writeLocalStorage } from './browserStorage';

export const MEDIA_LIST_CACHE_TTL_MS = 30_000;
export const MEDIA_LIST_CHANGE_KEY = 'rdwiki.media-list-change';
const MAX_ENTRIES = 64;
const MAX_BYTES = 2 * 1024 * 1024;
const paths = new Set(['/api/image/folder/list', '/api/image/view', '/api/image/search', '/api/image/inventory']);
type Entry = { body: string; headers: [string, string][]; expiresAt: number; bytes: number };
const entries = new Map<string, Entry>();
let totalBytes = 0;
let generation = 0;
let listening = false;

/** Only short-lived JSON metadata lives in memory, never video bytes or browser storage. */
export function clearMediaListCache() {
  generation++;
  entries.clear();
  totalBytes = 0;
}

function listenForChanges() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('storage', event => {
    if (event.key === MEDIA_LIST_CHANGE_KEY) clearMediaListCache();
  });
  window.addEventListener('focus', clearMediaListCache);
  window.addEventListener('rdwiki-auth-changed', clearMediaListCache);
}

/** Successful edits invalidate every list/filter and notify other open tabs. */
export function mediaListsChanged() {
  clearMediaListCache();
  writeLocalStorage(MEDIA_LIST_CHANGE_KEY, `${Date.now()}:${Math.random()}`);
}

function remove(key: string) {
  const entry = entries.get(key);
  if (entry) totalBytes -= entry.bytes;
  entries.delete(key);
}

export async function fetchMediaList(url: string, { signal, force = false }: {
  signal?: AbortSignal | null;
  force?: boolean;
} = {}): Promise<Response> {
  const parsed = new URL(url, 'https://rdwiki.local');
  if (parsed.origin !== 'https://rdwiki.local' || !paths.has(parsed.pathname)) {
    throw new Error('Unsupported media list URL');
  }
  if (signal?.aborted) throw Object.assign(new Error('Request aborted'), { name: 'AbortError' });
  listenForChanges();
  if (force) clearMediaListCache();
  parsed.searchParams.delete('ts');
  parsed.searchParams.sort();
  const key = parsed.pathname + parsed.search;
  const enabled = typeof window !== 'undefined';
  const cached = enabled ? entries.get(key) : undefined;
  if (cached && cached.expiresAt > Date.now()) {
    entries.delete(key);
    entries.set(key, cached);
    return new Response(cached.body, { headers: cached.headers });
  }
  if (cached) remove(key);

  const version = generation;
  const response = await fetch(key, { cache: 'no-store', signal });
  if (response.status === 401 || response.status === 403) clearMediaListCache();
  if (!enabled || !response.ok) return response;
  const body = await response.clone().text();
  // Conservatively bound UTF-16 memory; a broad folder cannot grow this cache indefinitely.
  const bytes = body.length * 2;
  if (signal?.aborted || version !== generation || bytes > MAX_BYTES) return response;
  try { JSON.parse(body); } catch { return response; }
  for (const [oldKey, entry] of entries) {
    if (entry.expiresAt <= Date.now()) remove(oldKey);
  }
  remove(key);
  while (entries.size >= MAX_ENTRIES || totalBytes + bytes > MAX_BYTES) {
    remove(entries.keys().next().value!);
  }
  entries.set(key, { body, bytes, headers: [...response.headers.entries()], expiresAt: Date.now() + MEDIA_LIST_CACHE_TTL_MS });
  totalBytes += bytes;
  return response;
}

export async function fetchMediaMutation(url: string, init: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (response.ok) mediaListsChanged();
  return response;
}
