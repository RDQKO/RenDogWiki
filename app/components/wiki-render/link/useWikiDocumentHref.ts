'use client';

import { useSyncExternalStore } from 'react';
import { subscribeToWikiDocuments } from '@/wiki/lib/wikiDocumentLinks';
import { normalizeToAppHref } from './linkUtils';

export default function useWikiDocumentHref(rawHref: string) {
  return useSyncExternalStore(
    subscribeToWikiDocuments,
    () => normalizeToAppHref(rawHref),
    () => normalizeToAppHref(rawHref),
  );
}
