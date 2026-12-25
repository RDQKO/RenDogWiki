'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GuideComparison } from '@/types/slate';
import ManagedImage from '@/components/common/ManagedImage';
import { cdn } from '@lib/cdn';

export function Comparison({value}: {value:GuideComparison}) {
  const side = value.columns === 3;
  return <dl className="rd-comparison" data-cols={value.columns}>
    {value.items.map(({label,value:detail,icon},i)=>{
      const badge = icon && (/^(?:https?:\/\/|\/images\/)/i.test(icon)
        ? <ManagedImage src={cdn(icon)} width={36} height={36} alt="" loading="lazy" />
        : <span aria-hidden>{icon}</span>);
      return <div key={i}>
        {side && badge}
        <dt>{!side && badge}{label}</dt>
        <dd>{detail}</dd>
      </div>;
    })}
  </dl>;
}

type CopyResult = { attempt: number; error: boolean; anchor: HTMLButtonElement };

function CopyBubble({ anchor, error }: CopyResult) {
  const bubble = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = bubble.current!;
    function position() {
      const rect = anchor.getBoundingClientRect();
      const middle = rect.left + rect.width / 2;
      const left = Math.max(8, Math.min(middle - el.offsetWidth / 2, window.innerWidth - el.offsetWidth - 8));
      const below = rect.top < el.offsetHeight + 28;
      el.dataset.below = String(below);
      el.style.top = (below ? rect.bottom + 12 : rect.top - el.offsetHeight - 8) + 'px';
      el.style.left = left + 'px';
      el.style.setProperty('--rd-tip-x', (middle - left) + 'px');
    }
    position();
    window.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    return () => {
      window.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
    };
  }, [anchor]);
  // Place the bubble outside clipped table cells and scrollable guide panels.
  return createPortal(
    <span ref={bubble} className="rd-command-bubble" aria-hidden="true" data-error={error}>
      {error ? '명령어를 직접 복사해 주세요' : 'copied!'}
    </span>,
    document.body,
  );
}

function Command({ command }: { command: string }) {
  const [result, setResult] = useState<CopyResult | null>(null);
  const latest = useRef(0);
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), result.error ? 2200 : 1150);
    return () => window.clearTimeout(timer);
  }, [result]);

  async function copy(event: React.MouseEvent<HTMLButtonElement>) {
    const anchor = event.currentTarget;
    const attempt = ++latest.current;
    setResult(null);
    let error = false;
    try {
      await navigator.clipboard.writeText(command);
    } catch {
      error = true;
    }
    if (attempt === latest.current && anchor.isConnected) setResult({ attempt, error, anchor });
  }
  return <>
    <button type="button" className="rd-chat-command" aria-label={command + ' 명령어 복사'} onClick={copy}>
      {command}
    </button>
    <span className="rd-command-status" role="status">
      {result && (result.error ? '명령어를 직접 복사해 주세요' : '명령어가 복사되었습니다')}
    </span>
    {result && <CopyBubble key={result.attempt} {...result} />}
  </>;
}

// Only turn explicitly bracketed chat commands into buttons in read mode.
export function CommandText({text}:{text:string}) {
  return <>{text.split(/\[\s*(\/[가-힣A-Za-z0-9_-]+)\s*\]/g).map((part,i)=>
    i%2===1 ? <Command key={i} command={part}/> : part
  )}</>;
}
