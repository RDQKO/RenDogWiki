import { findLegacyWikiDocumentId } from './legacyWikiDocumentLinks';

export type WikiDocumentMetadata = {
  id: number;
  path: string | number | null;
  title: string;
};

// Reuse metadata already loaded by bootstrap or the existing link preview request.
// Resolving a legacy link must not issue a second metadata/DB request.
const documentsById = new Map<number, WikiDocumentMetadata>();
const documentsByAddress = new Map<string, number>();
const listeners = new Set<() => void>();
const addressKey = (path: string, title: string) => JSON.stringify([path, title]);

export function validWikiDocumentId(value: unknown): number | null {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function createWikiDocumentHref(id: number | string, hash = ''): string {
  const documentId = validWikiDocumentId(id);
  if (documentId == null) return '/wiki';
  const url = new URL('/wiki', 'https://rdwiki.local');
  url.searchParams.set('id', String(documentId));
  if (hash) url.hash = hash;
  return `${url.pathname}${url.search}${url.hash}`;
}

export function rememberWikiDocuments(documents: readonly WikiDocumentMetadata[], replace = false) {
  if (replace) {
    documentsById.clear();
    documentsByAddress.clear();
  }
  let changed = replace;
  for (const document of documents) {
    const id = validWikiDocumentId(document.id);
    if (id == null || typeof document.title !== 'string') continue;
    const path = String(document.path ?? '0');
    const previous = documentsById.get(id);
    if (previous?.title === document.title && String(previous.path ?? '0') === path) continue;
    if (previous) documentsByAddress.delete(addressKey(String(previous.path ?? '0'), previous.title));
    documentsById.set(id, { id, path, title: document.title });
    documentsByAddress.set(addressKey(path, document.title), id);
    changed = true;
  }
  if (changed) for (const listener of listeners) listener();
}

export function getWikiDocumentMetadata(id: number): WikiDocumentMetadata | undefined {
  return documentsById.get(id);
}

export function subscribeToWikiDocuments(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function resolveWikiDocumentId(url: URL): number | null {
  if (url.searchParams.has('id')) return validWikiDocumentId(url.searchParams.get('id'));
  const path = url.searchParams.get('path');
  const title = url.searchParams.get('title')?.replace(/_/g, ' ').trim();
  if (path == null || !title) return null;
  return documentsByAddress.get(addressKey(path, title)) ?? findLegacyWikiDocumentId(path, title);
}
