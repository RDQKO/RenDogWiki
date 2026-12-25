'use client';

import React, { useState } from 'react';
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

function Command({command}:{command:string}) {
  const [status,setStatus]=useState('');
  async function copy(){
    try {
      await navigator.clipboard.writeText(command);
      setStatus('복사했어요');
    } catch {
      setStatus('명령어를 직접 복사해 주세요');
    }
    window.setTimeout(()=>setStatus(''),1600);
  }
  return <button type="button" className="rd-chat-command" title="명령어 복사" onClick={copy}>
    {command}
    <span role="status">{status}</span>
  </button>;
}

// Only turn explicitly bracketed chat commands into buttons in read mode.
export function CommandText({text}:{text:string}) {
  return <>{text.split(/\[\s*(\/[가-힣A-Za-z0-9_-]+)\s*\]/g).map((part,i)=>
    i%2===1 ? <Command key={i} command={part}/> : part
  )}</>;
}
