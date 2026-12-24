'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Node, type Descendant } from 'slate';
import { isPriceBlock, matchPriceName, mergePriceRows } from '@/components/wiki-render/price-table/priceGroups';
import {
  createWikiDocumentHref, getWikiDocumentMetadata, resolveWikiDocumentId, subscribeToWikiDocuments,
} from '../wikiDocumentLinks';
import { isPriceCatalogue, PriceDocument } from './PriceTableReadAdapter';
import styles from './priceComparison.module.css';

// Derive the tabs from the author's links. Bootstrap already contains the document IDs.
export function linkedPriceIds(nodes: Descendant[]) {
  const ids = new Set<number>();
  for (const node of nodes) {
    if (!('type' in node)) continue;
    const links = node.type === 'link-block-row' ? node.children : [node];
    for (const link of links) {
      if (link.type !== 'link-block') continue;
      try {
        const url = new URL(link.url, 'https://ren-dog-wiki.vercel.app');
        if (url.pathname !== '/wiki' || url.origin !== 'https://ren-dog-wiki.vercel.app') continue;
        const id = resolveWikiDocumentId(url);
        if (id && id !== 274 && String(getWikiDocumentMetadata(id)?.path) === '38') ids.add(id);
      } catch { /* Keep unrecognized addresses in the original link list. */ }
    }
  }
  return Array.from(ids);
}

type Props = { nodes: Descendant[]; children: React.ReactNode };

export default function PriceHub({ nodes, children }: Props) {
  const ids = useSyncExternalStore(subscribeToWikiDocuments,
    () => linkedPriceIds(nodes).join(','), () => '');
  const [id, setId] = useState<number | 'all' | null>(null);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState<{ term: string }>();
  const cache = React.useRef(new Map<number, Descendant[]>());
  const [result, setResult] = useState<{ id: number | 'all'; failed: number[] }>();

  useEffect(() => {
    if (id == null || (id === 'all' && (!search || !ids))) return;
    const controller = new AbortController();
    const { signal } = controller;
    const queue = (id === 'all' ? ids.split(',').map(Number) : [id])
      .filter(key => !cache.current.has(key));
    const failed: number[] = [];
    async function worker() {
      while (!signal.aborted && queue.length) {
        const key = queue.shift()!;
        try {
          const response = await fetch('/api/documents?id=' + key, { signal });
          if (!response.ok) throw new Error();
          const doc = await response.json();
          const rows = Number(doc.id) === key && Array.isArray(doc.content)
            ? mergePriceRows(doc.content) : [];
          if (!isPriceCatalogue(rows)) throw new Error();
          if (!signal.aborted) cache.current.set(key, rows);
        } catch {
          if (!signal.aborted) failed.push(key);
        }
      }
    }
    // The user must submit an all-category query before fetching other documents.
    // Two workers share a queue. Failed requests can be retried on the next search.
    void Promise.all([worker(), worker()]).then(() => {
      if (!signal.aborted) setResult({ id, failed });
    });
    return () => controller.abort();
  }, [id, ids, search]);

  function select(next: typeof id) {
    if (id === next) return;
    setResult(undefined);
    setSearch(undefined);
    setId(next);
  }
  if (!ids) return <>{children}</>;
  const categories = ids.split(',').map(Number);
  const term = id === 'all' ? search?.term : undefined;
  const matches = (id === 'all' ? categories : typeof id === 'number' ? [id] : [])
    .filter(key => cache.current.get(key)?.some(node => isPriceBlock(node) &&
      (!term || node.items.some(item => matchPriceName(item.name || '', term)))));
  return <div className={styles.root}>
    <div className={styles.controls}>
      <div role="group" aria-label="시세표 분류" className={styles.hub}>
        <button type="button" aria-pressed={!id} onClick={() => select(null)}>문서 목록</button>
        <button type="button" aria-pressed={id === 'all'} onClick={() => select('all')}>전체 검색</button>
        {categories.map(key => <button type="button" key={key}
          aria-pressed={id === key} onClick={() => select(key)}>{getWikiDocumentMetadata(key)?.title}</button>)}
      </div>
    </div>
    {id === 'all' && <form className={styles.search} onSubmit={event => {
      event.preventDefault();
      if (!input.trim()) return;
      setResult(undefined);
      setSearch({ term: input.trim() });
    }}>
      <input type="search" aria-label="전체 시세 검색" placeholder="모든 분류에서 아이템 찾기"
        value={input} onChange={event => setInput(event.target.value)} />
      <button className={styles.submit} type="submit" disabled={!input.trim()}>검색</button>
    </form>}
    {id == null ? children : id === 'all' && !term ? null : result?.id !== id ?
      <p role="status">시세표를 불러오는 중입니다.</p> : <>
        {result.failed.length > 0 && <div role="status">
          불러오지 못한 시세표 {result.failed.map(key =>
            <a key={key} className={styles.source} href={createWikiDocumentHref(key)}>
              {getWikiDocumentMetadata(key)?.title} 원문 보기 ↗
            </a>)}
        </div>}
        {term && <p role="status">‘{term}’ 검색 결과 · {matches.length}개 분류</p>}
        {matches.map(key => {
          const rows = cache.current.get(key)!;
          const title = getWikiDocumentMetadata(key)?.title;
          return <section key={key} aria-label={title}>
            <div className={styles.summary}>
              {term && <strong>{title}</strong>}
              <a className={styles.source} href={createWikiDocumentHref(key)}>{title} 문서 열기 ↗</a>
            </div>
            <PriceDocument nodes={rows} fixedQuery={term}
              rendered={rows.map((node, i) => 'type' in node && node.type.startsWith('heading-')
                ? <h3 key={i} className={styles.heading}>{Node.string(node)}</h3> : null)} />
          </section>;
        })}
      </>}
  </div>;
}
