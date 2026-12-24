'use client';

import React, { useEffect, useState } from 'react';
import type { Descendant } from 'slate';
import { cdn, withVersion } from '@lib/cdn';
import SmartImage from '@/components/common/SmartImage';
import { ColoredCompressedText } from '@/components/wiki-render/price-table/PriceTableRenderer';
import { preparePriceTableItems } from '@/components/wiki-render/price-table/priceTableViewModel';
import type { PriceTablePreparedItem, PriceTableRawItem } from '@/components/wiki-render/price-table/types';
import {
  isPriceBlock, isPriceSpacer, matchPriceName, splitPriceColumns,
} from '@/components/wiki-render/price-table/priceGroups';
import styles from './priceComparison.module.css';

type PriceProps = { node: { items?: PriceTableRawItem[] }; compact?: boolean };
type Layout = 'all' | 'split' | 'stage';

function Search({ value, change, count }: {
  value: string; change: (value: string) => void; count: number;
}) {
  return <div className={styles.search}>
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
    </svg>
    <input type="search" aria-label="시세표 아이템 검색" placeholder="아이템 이름으로 시세 찾기"
      value={value} onChange={event => change(event.target.value)} />
    <span role="status">{count}개</span>
  </div>;
}

function CopyPrice({ name, stage, value }: { name: string; stage: string; value: string | number }) {
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 1400);
    return () => window.clearTimeout(timer);
  }, [message]);
  const text = String(value).trim();
  if (!text) return <>—</>;
  if (!/^[0-9:~\s]+$/.test(text) || !/[1-9]/.test(text)) {
    return <ColoredCompressedText value={value} />;
  }
  return <button type="button" className={styles.copy} title={message || '시세 복사'}
    aria-label={message || (name + ' ' + stage + ' ' + text + ' 시세 복사')}
    data-feedback={message || undefined}
    onClick={async () => {
      try {
        await window.navigator.clipboard.writeText(text);
        setMessage('복사됨');
      } catch {
        setMessage('복사 실패');
      }
    }}>
    <ColoredCompressedText value={value}/>
  </button>;
}

function StageTable({ items, stages }: {
  items: PriceTablePreparedItem[]; stages: string[];
}) {
  const [choice, setChoice] = useState<Layout>();
  const [stage, setStage] = useState<string>();
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 768px)');
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const many = stages.length > 2;
  const layout = !many ? 'all' : choice ?? (narrow ? 'split' : 'all');
  const selected = stage && stages.includes(stage) ? stage : stages.at(-1);
  const visible = stages.map((name, i) => ({ name, i }))
    .filter(({ name }) => layout !== 'stage' || name === selected);
  const options = [['all', '전체 비교'], ['split', '두 줄 보기'], ['stage', '단계별']] as const;
  const scroll = React.useRef<HTMLDivElement>(null);

  return <section className={styles.comparison} data-layout={layout} data-wide={many && layout === 'all'}>
    {many && <div className={styles.controls}>
      <div role="group" aria-label="시세 표시 방식">
        {options.map(([id, label]) => <button type="button" key={id}
          aria-pressed={layout === id} onClick={() => {
            setChoice(id);
            if (scroll.current) scroll.current.scrollLeft = 0;
          }}>{label}</button>)}
      </div>
      {layout === 'all' && narrow && <div className={styles.pan}>
        <small>좌우로 밀어 보세요</small>
        {[-1, 1].map(dir => <button type="button" key={dir} aria-label={dir < 0 ? '이전 단계 보기' : '다음 단계 보기'}
          onClick={() => scroll.current?.scrollBy({ left: dir * 180 })}>{dir < 0 ? '‹' : '›'}</button>)}
      </div>}
      {layout === 'stage' && <div role="group" aria-label="각성 단계">
        {stages.map(name => <button key={name} type="button" aria-pressed={name === selected}
          onClick={() => setStage(name)}>{name}</button>)}
      </div>}
    </div>}
    <div ref={scroll} className={styles.scroll} tabIndex={many && layout === 'all' ? 0 : undefined}>
      <table className={styles.table} aria-label="아이템 시세">
        <thead><tr><th scope="col">아이템</th>
          {visible.map(({ name, i }) => <th key={i} scope="col">{name}</th>)}
        </tr></thead>
        <tbody>{items.map((item, index) => <tr key={item.viewKey + '-' + index}>
          <th scope="row"><span className={styles.item}>
            {item.image && <SmartImage src={withVersion(cdn(item.image))} width={36} height={36}
              loading="lazy" alt="" />}
            {item.displayName}
          </span></th>
          {visible.map(({ name, i }) => <td key={i}>
            {layout === 'split' && <small>{name}</small>}
            <CopyPrice name={item.displayName} stage={name} value={item.prices[i]} />
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

export default function PriceTableReadAdapter({ node, compact = false }: PriceProps) {
  const [query, setQuery] = useState('');
  const items = React.useMemo(() => preparePriceTableItems(node.items), [node.items]);
  if (!items.length) return null;
  const filtered = compact ? items : items.filter(item => matchPriceName(item.displayName, query));
  return <div data-wiki-block="price-table-card" className={styles.root}>
    {!compact && <Search value={query} change={setQuery} count={filtered.length} />}
    {!filtered.length && <p>일치하는 아이템이 없습니다.</p>}
    {splitPriceColumns(filtered).map((group, i) =>
      <StageTable key={i + '-' + group.stages.join('/')} {...group}/>)}
  </div>;
}

// One search field for a whole price catalogue. Keep original heading nodes
// and their IDs so the existing outline and hash navigation continue to work.
export function PriceDocument({ nodes, rendered, fixedQuery }: {
  nodes: Descendant[]; rendered: React.ReactNode[]; fixedQuery?: string;
}) {
  const [localQuery, setQuery] = useState('');
  const query = fixedQuery ?? localQuery;
  useEffect(() => {
    const reset = () => setQuery('');
    window.addEventListener('rdwiki:search-hash-nav', reset, true);
    window.addEventListener('hashchange', reset);
    return () => {
      window.removeEventListener('rdwiki:search-hash-nav', reset, true);
      window.removeEventListener('hashchange', reset);
    };
  }, []);
  const results: React.ReactNode[] = [];
  let total = 0;
  const headings: React.ReactNode[] = [];
  nodes.forEach((node, i) => {
    if (!isPriceBlock(node)) {
      if ('type' in node && node.type.startsWith('heading-')) {
        if (!query.trim()) results.push(rendered[i]);
        else {
          const depth = ['heading-one', 'heading-two', 'heading-three'].indexOf(node.type);
          headings.length = depth;
          headings[depth] = rendered[i];
        }
      }
      return;
    }
    const items = node.items.filter(item => matchPriceName(item.name || '', query));
    if (!items.length) return;
    total += items.length;
    results.push(...headings, <PriceTableReadAdapter key={i} node={{items}} compact />);
    headings.length = 0;
  });
  return <>
    {fixedQuery == null && <Search value={query} change={setQuery} count={total} />}
    {results}
    {!total && <p>일치하는 아이템이 없습니다.</p>}
  </>;
}

export function isPriceCatalogue(nodes: Descendant[]) {
  return nodes.some(isPriceBlock) && nodes.every(node => isPriceBlock(node) ||
    isPriceSpacer(node) || ('type' in node && (node.type === 'divider' || ['heading-one','heading-two','heading-three'].includes(node.type))));
}
