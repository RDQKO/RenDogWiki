'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Node } from 'slate';
import type { GuideGroup, GuidePanel } from '@/types/slate';
import ManagedImage from '@/components/common/ManagedImage';
import { cdn } from '@lib/cdn';

export function GuideIcon({ icon }: { icon?: string }) {
  if (!icon) return null;
  return /^https?:\/\//.test(icon)
    ? <ManagedImage src={cdn(icon)} alt="" width={28} height={28} />
    : <span aria-hidden>{icon}</span>;
}

const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/\s/g, '');

function matches(panel: GuidePanel, query: string) {
  const results: string[] = [];
  const visit = (node: Node) => {
    if (!('children' in node)) return;
    if ('type' in node && node.type === 'table-row') {
      const row = node.children.map(cell => Node.string(cell)).join(' · ');
      if (normalize(row).includes(query)) results.push(row);
    } else node.children.forEach(visit);
  };
  visit(panel);
  if (!results.length && normalize(panel.title + Node.string(panel)).includes(query)) results.push(panel.title);
  return results;
}

export default function GuideReader({ group, children }: { group: GuideGroup; children: React.ReactNode }) {
  const [selected, setSelected] = useState(0);
  const [query, setQuery] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const tabs = group.type === 'guide-tabs';
  const panels = group.children;
  const active = Math.min(selected, panels.length - 1);
  const contents = React.Children.toArray(children);

  useEffect(() => {
    const box = root.current;
    if (!box || !tabs) return;
    function open(event: Event) {
      const panel = event.target as HTMLElement;
      if (panel.parentElement !== box) return;
      // Hash navigation measures the target in the same task.
      for (const item of Array.from(box!.children)) {
        if (item instanceof HTMLElement && item.hasAttribute('data-guide-panel')) item.hidden = item !== panel;
      }
      setQuery('');
      setSelected(Number(panel.dataset.guidePanel));
    }
    box.addEventListener('rdwiki:open-panel', open);
    return () => box.removeEventListener('rdwiki:open-panel', open);
  }, [tabs]);
  useEffect(() => {
    if (tabs) window.dispatchEvent(new Event('rdwiki:tab-change'));
  }, [tabs, active]);

  function select(index: number) {
    setSelected(index);
    setQuery('');
  }
  const term = normalize(query);
  const results = term ? panels.flatMap((p, index) => matches(p, term).map(label => ({ label, index }))) : [];
  return <div className="rd-guide" ref={root}>
    {tabs && group.searchable && <div className="rd-guide-search">
      <input type="search" aria-label="전체 탭 검색" placeholder="전체 탭 검색" value={query} onChange={e => setQuery(e.target.value)} />
      {term && <div className="rd-results">
        <small role="status">검색 결과 {results.length}건</small>
        {results.map(({ label, index }, j) => <button key={j} type="button" onClick={() => select(index)}>
          <strong>{panels[index].title}</strong> {label}
        </button>)}
      </div>}
    </div>}
    {tabs && <div className="rd-tabs" role="tablist" aria-label="문서 탭">
      {panels.map((panel, i) => <button type="button" role="tab" key={i}
        id={prefix + '-tab-' + i} aria-controls={prefix + '-panel-' + i}
        aria-selected={active === i} tabIndex={active === i ? 0 : -1}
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
    </div>}
    {panels.map((panel, i) => <div key={i} className={tabs ? 'rd-guide-panel' : 'rd-step'}
      role={tabs ? 'tabpanel' : undefined} data-guide-panel={tabs ? i : undefined}
      id={prefix + '-panel-' + i} aria-labelledby={tabs ? prefix + '-tab-' + i : undefined}
      hidden={tabs && i !== active}>
      <h3 className="rd-guide-title">{!tabs && <span className="rd-number">{i + 1}</span>}
        <GuideIcon icon={panel.icon} />{panel.title}</h3>
      {contents[i]}
    </div>)}
  </div>;
}
