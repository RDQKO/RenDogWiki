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

type ItemRenderer = (item: PriceTablePreparedItem, image: React.ReactNode) => React.ReactNode;
type PriceProps = {
  node: { items?: PriceTableRawItem[] };
  compact?: boolean;
  renderItem?: (item: PriceTablePreparedItem, index: number, image: React.ReactNode) => React.ReactNode;
};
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

function StageTable({ items, stages, renderItem }: {
  renderItem?: ItemRenderer;
  items: PriceTablePreparedItem[]; stages: string[];
}) {
  const many = stages.length > 2;
  const [desktopLayout, setDesktopLayout] = useState<Layout>('all');
  const [stage, setStage] = useState<string>();
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (!many) return;
    const media = window.matchMedia('(max-width: 768px)');
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [many]);
  const layout = !many ? 'all' : narrow ? 'split' : desktopLayout;
  const selected = stage && stages.includes(stage) ? stage : stages.at(-1);
  const visible = stages.map((name, i) => ({ name, i }))
    .filter(({ name }) => layout !== 'stage' || name === selected);
  const options = [['all', '전체 비교'], ['split', '두 줄 보기'], ['stage', '단계별']] as const;
  const scroll = React.useRef<HTMLDivElement>(null);

  return <section className={styles.comparison} data-layout={layout} data-wide={many && layout === 'all'}>
    {many && !narrow && <div className={styles.controls}>
      <div role="group" aria-label="시세 표시 방식">
        {options.map(([id, label]) => <button type="button" key={id}
          aria-pressed={layout === id} onClick={() => {
            setDesktopLayout(id);
            if (scroll.current) scroll.current.scrollLeft = 0;
          }}>{label}</button>)}
      </div>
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
        <tbody>{items.map((item, index) => {
          const image = item.image && <SmartImage src={withVersion(cdn(item.image))} width={36}
            height={36} loading="lazy" alt="" />;
          return <tr key={item.viewKey + '-' + index}>
            <th scope="row"><span className={styles.item}>
              {renderItem ? renderItem(item, image) : <>{image}{item.displayName}</>}
            </span></th>
            {visible.map(({ name, i }) => <td key={i}>
              {layout === 'split' && <small>{name}</small>}
              <CopyPrice name={item.displayName} stage={name} value={item.prices[i]} />
            </td>)}
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}

export default function PriceTableReadAdapter({ node, compact = false, renderItem }: PriceProps) {
  const [query, setQuery] = useState('');
  const items = React.useMemo(() => preparePriceTableItems(node.items), [node.items]);
  // Keep the original row identity through filtering and stage grouping, even for duplicate IDs.
  const renderRow = React.useMemo(() => {
    if (!renderItem) return;
    const indices = new Map(items.map((item, i) => [item, i]));
    return (item: PriceTablePreparedItem, image: React.ReactNode) => renderItem(item, indices.get(item)!, image);
  }, [items, renderItem]);
  if (!items.length) return null;
  const filtered = compact ? items : items.filter(item => matchPriceName(item.displayName, query));
  return <div data-wiki-block="price-table-card" className={styles.root}>
    {!compact && <Search value={query} change={setQuery} count={filtered.length} />}
    {!filtered.length && <p>일치하는 아이템이 없습니다.</p>}
    {splitPriceColumns(filtered).map((group, i) =>
      <StageTable key={i + '-' + group.stages.join('/')} {...group} renderItem={renderRow}/>)}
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
