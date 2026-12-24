'use client';

import React, { useEffect, useState } from 'react';
import './palette.css';

const samples = [
  ['0', '기존', '기존 흰색 화면'],
  ['A', '미색', '흰 헤더와 따뜻한 미색 본문'],
  ['B', '청회색', '흰 헤더와 푸른 회색 본문'],
  ['C', '세이지', '연녹색 본문과 짙은 녹색 표 머리글'],
  ['D', '연두', '연두색 헤더와 흰 본문'],
  ['E', '숲', '짙은 숲색 헤더와 밝은 회백색 본문'],
  ['F', '숲·세이지', '숲색 헤더와 세이지 본문·표'],
] as const;

// The preview is opt-in. Never persist a trial palette as a user's theme.
export default function PalettePreview({children}:{children:React.ReactNode}) {
  const [choice,setChoice] = useState<string>();
  const [compact,setCompact] = useState(false);
  useEffect(()=>{
    const key = new URLSearchParams(window.location.search).get('palette')?.toUpperCase();
    if (samples.some(([code])=>code===key)) setChoice(key);
  },[]);
  return <div className="wiki-app" data-palette={choice === 'F' ? undefined : choice}>
    {children}
    {choice && <aside aria-label="배경색 비교" className="rd-palette" data-compact={compact}>
      <div role="group" aria-label="색상 시안">
        {samples.map(([code,name,detail])=><button type="button" key={code}
          data-swatch={code} title={detail} onClick={()=>setChoice(code)}
          aria-label={code + ' ' + detail} aria-pressed={code===choice}>
          <i aria-hidden/>{code==='0'?'기존':code}{code!=='0' && <span>{name}</span>}
        </button>)}
      </div>
      <small>밝은 화면에서 배경색을 비교할 수 있어요.</small>
      <button type="button" aria-label={compact?'색상 시안 펼치기':'색상 시안 접기'}
        aria-expanded={!compact} onClick={()=>setCompact(!compact)}>
        {compact ? '배경 비교 · '+ (choice==='0'?'기존':choice) : <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="1.8"/></svg>}
      </button>
    </aside>}
  </div>;
}
