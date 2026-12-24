'use client';

import { useEffect, useState } from 'react';
import type { Descendant } from 'slate';
import type { ParagraphElement, TableElement } from '@/types/slate';
import SlateEditor from '@/components/editor/SlateEditor';
import TableOfContents from '@/components/wiki/TableOfContents';
import WikiReadRenderer from '@/wiki/lib/WikiReadRenderer';
import { extractHeadings } from '@/wiki/lib/extractHeadings';
import { revealCollapsedAncestors } from '@/wiki/lib/collapsible';
import ThemeToggle from '@/components/common/ThemeToggle';
import '@wiki/css/wiki.css';
import '@wiki/css/reading.css';
import './review.css';

const p = (text:string):ParagraphElement => ({ type:'paragraph',children:[{text}] });
const table = (rows:string[][]):TableElement => ({
  type:'table',children:rows.map(row=>({type:'table-row',children:row.map(text=>({type:'table-cell',children:[p(text)]}))}))
});
const icon = 'https://d1y7k8qotewoph.cloudfront.net/images/191/1766482515054_c001f1ba35.webp';
const ticketIcon = 'https://d1y7k8qotewoph.cloudfront.net/images/231/1796622752058_14024dcf-a8e8-42d4-b656-73b5e62137c4.png';
const sample:Descendant[] = [
  {type:'heading-one',children:[{text:'광산 이용 방법'}]},
  p('광산 입장권을 사용하면 직접 광물을 채굴하거나 탐험대를 보낼 수 있어요.'),
  {type:'guide-steps',children:[
    {type:'guide-step',title:'곡괭이 준비하기',layout:'horizontal',children:[
      p('[ /광산 ] 명령어로 이동한 뒤 광산 입구 왼쪽에 있는 도루묵에게 곡괭이를 구매하세요. 아래 표에서 곡괭이마다 피해량과 내구도가 어떻게 다른지 비교할 수 있어요.'),
      {type:'image',url:'https://d1y7k8qotewoph.cloudfront.net/images/247/1767164212737_79eb243e38.webp',children:[{text:''}]}
    ]},
    {type:'guide-step',title:'입장권 사용하기',layout:'horizontal',children:[
      p('입장권을 손에 들고 우클릭한 뒤 사용할 수량을 선택하세요.'),
      {type:'image',url:'https://d1y7k8qotewoph.cloudfront.net/images/247/1767175727470_c11bebd6a8.png',caption:'입장권 수량 선택 화면',children:[{text:''}]},
      {type:'info-box',boxType:'warning',children:[{text:'선택한 수량만큼 입장권이 소모돼요.'}]},
      {type:'guide-comparison',columns:4,children:[{text:''}],
        items:['소형','중형','대형','특대형'].map((size,i)=>({icon:ticketIcon,label:'입장권 '+4**i+'개',value:size+' 광물'}))}
    ]},
    {type:'guide-step',title:'광물 채굴하기',children:[
      p('사용한 입장권 수에 맞는 광물을 찾아가세요. 울타리 안의 광물을 곡괭이로 좌클릭해 체력을 모두 깎으면 보상을 받아요.')
    ]}
  ]},
  {type:'heading-one',children:[{text:'채굴 도구 비교'}]},
  {type:'guide-tabs',searchable:true,children:[
    {type:'guide-tab',title:'곡괭이',icon,children:[table([['곡괭이','피해량','내구도'],['조잡한 곡괭이','1','80'],['일반 곡괭이','3','175'],['고급 곡괭이','5','195']])]},
    {type:'guide-tab',title:'잭해머',children:[table([['잭해머 종류','피해량','내구도'],['프로토타입 잭해머','6','20'],['잭해머','8','100']])]}
  ]},p('')
];

export default function Review() {
  const [content,setContent] = useState(sample);
  const [editing,setEditing] = useState(false);
  useEffect(()=>{
    const top = ()=>document.getElementById('wiki-scroll-root')?.scrollTo({top:0,behavior:'smooth'});
    const go = (e:Event)=>{
      const el=document.getElementById((e as CustomEvent).detail.domId);
      if(!el)return;
      revealCollapsedAncestors(el);
      requestAnimationFrame(()=>el.scrollIntoView({block:'center',behavior:'smooth'}));
    };
    window.addEventListener('rdwiki:search-hash-nav',go);
    window.addEventListener('rdwiki:document-top-nav',top);
    return ()=>{
      window.removeEventListener('rdwiki:search-hash-nav',go);
      window.removeEventListener('rdwiki:document-top-nav',top);
    };
  },[]);
  return <>
    <header className="rd-review-bar">
      <b>광산 · 편집 체험</b><span>예제 문서예요. 변경 내용은 새로고침하면 사라져요.</span>
      {!editing && <button type="button" onClick={()=>setEditing(true)}>예제 편집</button>}
      <ThemeToggle />
    </header>
    {editing ? <main className="wiki-editor-page">
      <SlateEditor initialDoc={{title:'광산',path:'design-review',tags:[],icon,content}}
        onPreview={value=>{setContent(value);setEditing(false)}}/>
    </main> : <div className="wiki-app"><div id="wiki-scroll-root" className="rd-review-scroll">
      <div className="rd-review-content">
        <main className="wiki-content-body"><div className="wiki-read-mobile-scope">
          <WikiReadRenderer content={content} readOnly/>
        </div></main>
        <aside className="wiki-toc-sidebar wiki-toc-sidebar-desktop">
          <TableOfContents headings={extractHeadings(content)} scrollRootSelector="#wiki-scroll-root" docTitle="광산" docIcon={icon}/>
        </aside>
      </div>
    </div></div>}
  </>;
}
