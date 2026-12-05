import { extractHeadings } from '@/wiki/lib/extractHeadings';
import { getWikiDocumentMetadata, rememberWikiDocuments, validWikiDocumentId } from '@/wiki/lib/wikiDocumentLinks';

import type {
  WikiDocDetail,
  WikiDocHeadingMeta,
} from './types';

import {
  parseInternalWikiHref,
} from './linkUtils';

const WIKI_DOC_DETAIL_CACHE_KEY =
  '__rdwiki_doc_detail_cache__';

const wikiDocDetailCache: Map<string, WikiDocDetail> =
  (globalThis as any)[WIKI_DOC_DETAIL_CACHE_KEY] ??
  new Map<string, WikiDocDetail>();

(globalThis as any)[WIKI_DOC_DETAIL_CACHE_KEY] =
  wikiDocDetailCache;

type ParsedInternalWikiHref = NonNullable<
  ReturnType<typeof parseInternalWikiHref>
>;

type WikiDocDetailResult = {
  parsed: ParsedInternalWikiHref;
  detail: WikiDocDetail;
};

async function loadWikiDocDetailByHref(
  rawHref: string,
): Promise<WikiDocDetailResult | null> {
  const parsed = parseInternalWikiHref(rawHref);

  if (!parsed) {
    return null;
  }

  let detail = wikiDocDetailCache.get(parsed.baseDocKey);

  const hasBasicMeta =
    !!detail &&
    (
      detail.title !== undefined ||
      detail.path !== undefined ||
      detail.tags !== undefined
    );

  if (!detail || !hasBasicMeta) {
    const query = new URLSearchParams();

    if (parsed.idParam) {
      query.set('id', parsed.idParam);
    } else {
      if (parsed.pathParam) {
        query.set('path', parsed.pathParam);
      }

      if (parsed.titleParam) {
        query.set('title', parsed.titleParam);
      }
    }

    if (![...query.keys()].length) {
      return null;
    }

    const response = await fetch(
      `/api/documents?${query.toString()}`,
      {
        cache: 'force-cache',
      },
    );

    if (!response.ok) {
      return null;
    }

    const responseText = await response.text();

    if (!responseText) {
      return null;
    }

    const data = JSON.parse(responseText);
    const documentId = validWikiDocumentId(data.id);
    if (documentId != null && typeof data.title === 'string' && !getWikiDocumentMetadata(documentId)) {
      rememberWikiDocuments([{ id: documentId, title: data.title, path: data.path ?? '0' }]);
    }
    const rawContent = (data as any).content;

    let slateContent: any[] = [];

    try {
      slateContent =
        typeof rawContent === 'string'
          ? JSON.parse(rawContent)
          : Array.isArray(rawContent)
            ? rawContent
            : [];
    } catch {
      slateContent = [];
    }

    let headingsMeta: WikiDocHeadingMeta[] = [];

    try {
      const headings = extractHeadings(
        Array.isArray(slateContent)
          ? slateContent
          : [],
      );

      headingsMeta = headings.map((heading: any) => ({
        id: String(heading.id ?? ''),
        icon: heading.icon ?? null,
      }));
    } catch {
      headingsMeta = [];
    }

    detail = {
      id: documentId ?? undefined,
      icon:
        String((data as any).icon ?? '').trim() ||
        null,

      title:
        String((data as any).title ?? '').trim() ||
        parsed.titleParam ||
        null,

      tags: Array.isArray((data as any).tags)
        ? (data as any).tags
            .map((tag: any) =>
              String(tag ?? '').trim(),
            )
            .filter(Boolean)
        : [],

      path:
        (data as any).path ??
        parsed.pathParam ??
        null,

      headings: headingsMeta,
    };

    wikiDocDetailCache.set(
      parsed.baseDocKey,
      detail,
    );
    if (documentId != null) wikiDocDetailCache.set(`id:${documentId}`, detail);
  }

  return {
    parsed,
    detail,
  };
}

const pendingDetails = new Map<string, Promise<WikiDocDetailResult | null>>();

export async function getWikiDocDetailByHref(rawHref: string): Promise<WikiDocDetailResult | null> {
  const parsed = parseInternalWikiHref(rawHref);
  if (!parsed) return null;
  const key = parsed.baseDocKey;
  let pending = pendingDetails.get(key);
  if (!pending) {
    pending = loadWikiDocDetailByHref(rawHref);
    pendingDetails.set(key, pending);
  }
  try {
    const result = await pending;
    // Concurrent callers may target different headings in the same document.
    return result ? { ...result, parsed } : null;
  } finally {
    if (pendingDetails.get(key) === pending) pendingDetails.delete(key);
  }
}
