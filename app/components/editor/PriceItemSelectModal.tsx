'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faMagnifyingGlass, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { ModalCard } from '@/components/common/Modal';
import { fetchLatestPriceItem } from '@/components/wiki-render/price-table/priceTableLiveService';
import { stagesByFormat } from '@/components/wiki-render/price-table/priceTableViewModel';
import type { PriceTableCardItem } from '@/types/slate';
import { priceItem } from './helpers/priceTable';
import styles from './render/price-table/priceEditor.module.css';

type Suggestion = { id: number; name: string; mode: string };
type Props = {
  mode: 'insert' | 'append' | 'replace';
  onClose: () => void;
  onSelect: (items: PriceTableCardItem[]) => void;
};

export default function PriceItemSelectModal({ mode, onClose, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [picked, setPicked] = useState<PriceTableCardItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [error, setError] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const alive = useRef(true);
  const multiple = mode !== 'replace';
  const title = { insert: '시세표 삽입', append: '아이템 추가', replace: '아이템 변경' }[mode];

  useEffect(() => {
    alive.current = true;
    window.dispatchEvent(new CustomEvent('editor:close-dropdowns'));
    const timer = window.setTimeout(() => input.current?.focus(), 0);
    return () => { alive.current = false; window.clearTimeout(timer); };
  }, []);

  useEffect(() => {
    const q = query.replace(/\u200b/g, '').trim();
    setActive(0);
    setSuggestions([]);
    setError('');
    setLoading(!!q);
    if (!q) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/prices/suggest?q=' + encodeURIComponent(q) + '&limit=15', {
          cache: 'no-store', signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const { items } = await response.json();
        if (!controller.signal.aborted) setSuggestions(Array.isArray(items) ? items : []);
      } catch {
        if (!controller.signal.aborted) setError('검색하지 못했습니다. 잠시 후 다시 시도해 주세요.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 180);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [query]);

  const unpick = (id?: number) => setPicked(values => values.filter(item => item.id !== id));
  const choose = async (item: Suggestion) => {
    if (selecting || loading) return;
    if (picked.some(value => value.id === item.id)) return unpick(item.id);
    setSelecting(true);
    setError('');
    const latest = await fetchLatestPriceItem(item.id);
    if (!alive.current) return;
    setSelecting(false);
    if (!latest) return setError('시세를 불러오지 못했습니다. 아이템을 다시 선택해 주세요.');
    const row = priceItem(latest);
    if (!multiple) return onSelect([row]);
    setPicked(values => [...values, row]);
    input.current?.focus();
    input.current?.select();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || !suggestions.length) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      void choose(suggestions[active]);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = (active + (event.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length;
      setActive(next);
      document.getElementById(listId + next)?.scrollIntoView?.({ block: 'nearest' });
    }
  };

  return <ModalCard open title={title} width={560} onClose={onClose} actions={<>
    <button type="button" className="rd-btn secondary" onClick={onClose}>취소</button>
    {multiple && <button type="button" className="rd-btn primary" disabled={!picked.length || selecting}
      onClick={() => onSelect(picked)}>{picked.length ? picked.length + '개 ' : ''}{mode === 'insert' ? '삽입' : '추가'}</button>}
  </>}>
    <div className={styles.picker}>
      <label className={styles.search}>
        <FontAwesomeIcon icon={faMagnifyingGlass}/>
        <input type="search" ref={input} value={query} onChange={e => setQuery(e.target.value)}
          placeholder="아이템 이름 검색" aria-label="시세 아이템 검색" role="combobox" aria-autocomplete="list"
          aria-expanded={!!suggestions.length} aria-controls={listId} onKeyDown={onKeyDown}
          aria-activedescendant={suggestions.length ? listId + active : undefined}/>
      </label>
      {multiple && <div className={styles.picked} aria-label="선택한 아이템">
        {!picked.length && <span>여러 아이템을 고르면 선택한 순서대로 표에 들어갑니다.</span>}
        {picked.map(item => <button key={item.id} type="button" aria-label={item.name + ' 선택 취소'}
          onClick={() => unpick(item.id)}>{item.name}<FontAwesomeIcon icon={faXmark}/></button>)}
      </div>}
      <div role="listbox" id={listId} aria-label="아이템 검색 결과" aria-multiselectable={multiple} className={styles.results}>
        {suggestions.map((item, i) => {
          const stages = stagesByFormat(item.mode);
          const selected = picked.some(value => value.id === item.id);
          return <button key={item.id} id={listId + i} type="button" role="option"
            aria-selected={selected} data-active={active === i} disabled={selecting} tabIndex={-1}
            onMouseEnter={() => setActive(i)} onClick={() => void choose(item)}>
            <span>{item.name}</span>
            <small>{stages.length > 2 ? '봉인 ~ MAX' : stages.join(' · ')}</small>
            <FontAwesomeIcon icon={selected ? faCheck : faPlus}/>
          </button>;
        })}
      </div>
      <div className={styles.hint} role="status">{error || (selecting ? '시세를 불러오는 중입니다.' :
        loading ? '검색 중입니다.' : !suggestions.length && query.trim() ? '일치하는 아이템이 없습니다.' :
        '선택한 아이템의 가격과 단계는 시세표에서 자동으로 불러옵니다.')}</div>
    </div>
  </ModalCard>;
}
