'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { GuideGroup, GuidePanel, TableCellElement } from '@/types/slate';
import ManagedImage from '@/components/common/ManagedImage';
import { cdn } from '@lib/cdn';
import { GuideTerm, markGuideText } from './GuideMatch';
import { searchGuides } from './guideSearch';
import PriceTableReadAdapter from '@/wiki/lib/read/PriceTableReadAdapter';

export function GuideIcon({ icon }: { icon?: string }) {
  if (!icon) return null;
  return /^(?:https?:\/\/|\/images\/)/i.test(icon)
    ? <ManagedImage pixelIcon src={cdn(icon)} alt="" width={28} height={28} />
    : <span aria-hidden>{icon}</span>;
}

function GuidePhoto({children, caption, align}:{children:React.ReactNode;caption?:string;align?:string}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [source,setSource] = useState('');
  return <figure className="rd-photo">
    <div data-align={align}>{children}
      <button type="button" aria-label={(caption || '공략 사진') + ' 확대'} onClick={e=>{
        const image = e.currentTarget.parentElement?.querySelector('img');
        if (!image) return;
        setSource(image.currentSrc || image.src);
        dialog.current?.showModal();
      }}>
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8m-4-4v8"/>
        </svg>
      </button>
    </div>
    {caption && <figcaption>{caption}</figcaption>}
    <dialog aria-label={caption || '확대 사진'} ref={dialog} onClose={()=>setSource('')}
      onClick={()=>dialog.current?.close()}>
      {source && <button type="button" className="rd-photo-zoomed" aria-label="확대 사진 닫기">
        <ManagedImage src={source} alt={caption || '공략 사진'}/>
      </button>}
      <button type="button" className="rd-photo-close" aria-label="닫기">×</button>
    </dialog>
  </figure>;
}

export function GuideBody({ panel, children, id, editing }: { panel: GuidePanel; children: React.ReactNode; id?: string; editing?:boolean }) {
  const step = panel.type === 'guide-step';
  const nodes = panel.children;
  const limit = nodes.findIndex(child => !['paragraph','info-box','image','video'].includes(child.type));
  const top = limit < 0 ? nodes : nodes.slice(0, limit);
  const media = top.map((child,i) => ['image','video'].includes(child.type) ? i : -1).filter(i => i >= 0);
  // Group only the introductory copy and screenshots, never a subsequent table or nested panel.
  const pair = step && panel.layout !== 'vertical' && media.length > 0 &&
    (panel.layout === 'horizontal' || (media.length === 1 && media[0] === top.length - 1));
  const parts = React.Children.toArray(children).map((part,i)=>{
    const node = nodes[i];
    return step && !editing && node?.type === 'image'
      ? <GuidePhoto key={i} caption={node.caption} align={node.textAlign}>{part}</GuidePhoto> : part;
  });
  const gallery = step && media.length>1 && (!panel.layout || panel.layout==='auto');
  const copy = parts.slice(0, top.length).filter((_,i) => !media.includes(i));
  return <div id={id} className="rd-guide-body">
    {gallery && !editing && parts.length === nodes.length ? <>
      {copy}
      <div className="rd-step-media">{media.map(i => parts[i])}</div>
      {parts.slice(top.length)}
    </> : pair && parts.length === nodes.length ? <>
      <div className={copy.length ? 'rd-step-row' : undefined}>
        {copy.length > 0 && <div>{copy}</div>}
        <div className="rd-step-media">{media.map(i => parts[i])}</div>
      </div>
      {parts.slice(top.length)}
    </> : editing ? children : parts}
  </div>;
}

type Props = {
  group: GuideGroup;
  children: React.ReactNode;
  renderCell: (cell: TableCellElement, index: number) => React.ReactNode;
};

export default function GuideReader({ group, children, renderCell }: Props) {
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const tabs = group.type === 'guide-tabs';
  const panels = group.children;
  const active = Math.min(selected, panels.length - 1);
  const contents = React.Children.toArray(children);
  const term = query.trim();
  const result = useMemo(() => searchGuides(panels, term), [panels, term]);

  useEffect(() => {
    const box = root.current;
    if (!box || !tabs) return;
    function open(event: Event) {
      const panel = event.target as HTMLElement;
      if (panel.parentElement !== box) return;
      for (const item of Array.from(box!.children)) {
        if (item instanceof HTMLElement && item.hasAttribute('data-guide-panel')) item.hidden = item !== panel;
      }
      setQuery('');
      setExpanded(false);
      setSelected(Number(panel.dataset.guidePanel));
    }
    box.addEventListener('rdwiki:open-panel', open);
    return () => box.removeEventListener('rdwiki:open-panel', open);
  }, [tabs]);
  useEffect(() => {
    if (tabs) window.dispatchEvent(new Event('rdwiki:tab-change'));
  }, [tabs, active, term, expanded]);

  function select(index: number) {
    setSelected(index);
    setExpanded(false);
    setQuery('');
  }
  function jump(index: number) {
    select(index);
    requestAnimationFrame(() => {
      const target = document.getElementById(prefix + '-tab-' + index);
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'nearest',inline:'nearest'});
    });
  }
  const location = (i:number) => <button type="button" className="rd-source" onClick={()=>jump(i)}>
    {group.numbered ? (i+1)+'쪽' : panels[i].title || (i+1)+'번 탭'}
  </button>;

  return <div className="rd-guide" ref={root}>
    {tabs && group.searchable && <div className="rd-tab-tools">
      <label className="rd-guide-search">
        <svg aria-hidden viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
        </svg>
        <input type="search" aria-label="전체 탭 검색" placeholder="전체 탭에서 검색" value={query}
          onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQuery(''); }}/>
      </label>
    </div>}
    {tabs && <div className="rd-tabs" data-numbered={!!group.numbered}>
      {panels.length > 1 && <button type="button" className="rd-expand"
        aria-label="전체 펼치기" aria-pressed={expanded && !term}
        title={expanded && !term ? '한 탭만 보기' : '전체 펼치기'}
        onClick={() => { setQuery(''); setExpanded(!!term || !expanded); }}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none"
          stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>
        </svg>
        전체
      </button>}
      <div className="rd-tab-options" role="tablist" aria-label="문서 탭">
        {panels.map((panel, i) => <button type="button" role="tab" key={i}
          id={prefix + '-tab-' + i} aria-controls={prefix + '-panel-' + i}
          aria-selected={!term && !expanded && active === i} tabIndex={active === i ? 0 : -1}
          title={panel.title} aria-label={panel.title || '탭 ' + (i + 1)} onClick={() => select(i)}
          onKeyDown={event => {
            const target = ({ ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: panels.length - 1 } as Record<string,number>)[event.key];
            if (target == null) return;
            event.preventDefault();
            const next = (target + panels.length) % panels.length;
            select(next);
            document.getElementById(prefix + '-tab-' + next)?.focus();
          }}>
          {group.numbered ? i + 1 : <><GuideIcon icon={panel.icon} />{panel.title}</>}
        </button>)}
      </div>
    </div>}
    {term && <GuideTerm.Provider value={term}><div className="rd-results">
      <div className="rd-result-count">
        <strong role="status">검색 결과 {result.count}건</strong>
        <button type="button" onClick={()=>setQuery('')}>검색 지우기</button>
      </div>
      {!result.count && <p>다른 검색어를 입력해 보세요.</p>}
      {result.tables.map(({header,rows}, key)=>
        <div key={key} className="rdwiki-table-block rd-result-table">
          <table className="rdwiki-table" aria-label="전체 탭 검색 결과"><tbody>
            <tr><td>위치</td>{header.children.map(renderCell)}</tr>
            {rows.map(({panel,row},i)=>
              <tr key={i}><td>{location(panel)}</td>{row.children.map(renderCell)}</tr>)}
          </tbody></table>
        </div>)}
      {result.prices.map(([i,items])=><div key={i}>
        {location(i)}
        <PriceTableReadAdapter node={{items}} compact/>
      </div>)}
    </div></GuideTerm.Provider>}
    {panels.map((panel, i) => <div key={i} className={tabs ? 'rd-guide-panel' : 'rd-step'}
      role={tabs ? 'tabpanel' : undefined} data-guide-panel={tabs ? i : undefined}
      data-accent={panel.accent || 'green'}
      id={prefix + '-panel-' + i} aria-labelledby={tabs ? prefix + '-tab-' + i : undefined}
      hidden={tabs && (term ? !result.whole.has(i) : !expanded && i !== active)}>
      {term && result.whole.has(i) && location(i)}
      {(!tabs || panel.children[0]?.type !== 'heading-two') && <h3 className="rd-guide-title">
        {!tabs && <span className="rd-number">{i + 1}</span>}
        <GuideIcon icon={panel.icon} />{markGuideText(panel.title || '', term)}
      </h3>}
      <GuideTerm.Provider value={result.whole.has(i) ? term : ''}>{contents[i]}</GuideTerm.Provider>
    </div>)}
  </div>;
}
