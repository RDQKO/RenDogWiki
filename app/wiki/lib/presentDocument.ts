import { Element, Node, type Descendant } from 'slate';
import type { ComparisonItem, CustomElement, GuideComparison, GuidePanel } from '@/types/slate';

// These are reading layouts for reviewed articles. They never enter a write payload.
// Match semantic sections, not offsets. A changed/unknown section stays in its source form.
export const ticketIcon = 'https://d1y7k8qotewoph.cloudfront.net/images/231/1796622752058_14024dcf-a8e8-42d4-b656-73b5e62137c4.png';
type Block = CustomElement;
const text = (node:Block) => Node.string(node).trim();
const empty = (node:Block) => node.type==='paragraph' &&
  node.children.every(child=>'text' in child && !child.text.trim());
const dense = (nodes:Block[]) => nodes.filter(n=>!empty(n));
export function comparison(items:ComparisonItem[],columns:GuideComparison['columns']=4):GuideComparison {
  return {type:'guide-comparison',columns,items,children:[{text:''}]};
}

function ticketCounts(node:Block) {
  if(node.type!=='paragraph' || node.children.some(c=>'type' in c && c.type!=='inline-mark')) return;
  const cells = text(node).split(/\s*\/\s*/).map(part=>part.match(/^(\d+)\s*개\s*[:：]\s*(\S+\s*광물)$/));
  if(cells.length<2 || cells.some(cell=>!cell))return;
  return comparison(cells.map(cell=>({icon:ticketIcon,label:'입장권 '+cell![1]+'개',value:cell![2]})));
}

function withoutLeadingArrow(node:Block):Block {
  if(node.type!=='paragraph')return node;
  const first=node.children.findIndex(child=>!('text' in child) || !!child.text.trim());
  const marker=node.children[first];
  if(!marker || !('type' in marker) || marker.type!=='inline-mark' || !('icon' in marker) || marker.icon!=='→') return node;
  return {...node,children:node.children.filter((_,i)=>i!==first)};
}

function step(title:string,children:Block[]):GuidePanel {
  return {type:'guide-step',title,layout:'horizontal',children:dense(children).map(withoutLeadingArrow)};
}

const mineTitles = new Map([
  ['광산에 입장합니다','광산으로 이동하기'],
  ['광산 입장권을 사용합니다','입장권 수량 고르기'],
  ['사용한 광산 입장권 개수에 해당하는 광물을 찾아 이동하세요','내 광물 찾기'],
  ['곡괭이로 광물의 체력을 감소시켜 채광을 진행합니다','곡괭이로 채광하기'],
  ['광물의 체력이 0이 되면 채광이 완료됩니다','체력이 0이 되면 보상 확인하기'],
]);
const mineCaptions = new Map([
  ['1767180120910_8cc8310ae7.webp','울타리 안의 광물'],
  ['1767175729682_f7ebbc3a16.webp','화면 상단의 광물 표시'],
]);

function instructions(nodes:Block[],mine:boolean):Block[] {
  const markers=nodes.flatMap((node,i)=>{
    if(node.type!=='paragraph' || !node.children.every(c=>'text' in c))return [];
    const match=text(node).match(/^(\d+(?:-\d+)?)\.\s+(.+)$/);
    return match?[{index:i,number:match[1],title:match[2]}]:[];
  });
  if(markers.map(m=>m.number).join(',')!==(mine?'1,2,3,4,5':'1,2,2-1,2-2'))return nodes;
  let end=nodes.findIndex((n,i)=>i>markers[markers.length-1].index && n.type==='divider');
  if(end===-1)end=nodes.length;
  const panels=markers.map(({index,title},i)=>{
    const body=nodes.slice(index+1,markers[i+1]?.index??end);
    return step(mine ? mineTitles.get(title) ?? title : title,body);
  });
  if(panels.some(p=>!p.children.length))return nodes;
  if(mine) {
    panels[2].layout='auto';
    const source=panels[2].children;
    source.forEach((node,i)=>{
      if(node.type!=='image' || node.caption)return;
      const caption=mineCaptions.get(node.url?.split('/').pop() || '');
      if(caption)source[i]={...node,caption};
    });
    const i=source.findIndex(n=>!!ticketCounts(n));
    if(i>=0) {
      panels[1].children.push(ticketCounts(source[i])!);
      source.splice(i,1);
    }
  }
  return [...nodes.slice(0,markers[0].index),{type:'guide-steps',children:panels},...nodes.slice(end)];
}

function towns(nodes:Block[]):Block[] {
  const start=nodes.findIndex(n=>n.type==='paragraph' && /^1차 전직\s*[:：]/.test(text(n)));
  if(start<0)return nodes;
  const items:ComparisonItem[]=[];
  for(const node of nodes.slice(start)){
    if(node.type!=='paragraph')break;
    const parts=text(node).match(/^(\d+차 전직)\s*[:：]\s*(.+)$/);
    if(!parts || node.children.some(c=>'type' in c && c.type!=='inline-image' && c.type!=='inline-mark'))break;
    const img=node.children.find(c=>'type' in c && c.type==='inline-image');
    items.push({label:parts[1],value:parts[2],icon:img && 'url' in img && typeof img.url==='string'?img.url:undefined});
  }
  if(items.length<2)return nodes;
  return [...nodes.slice(0,start),comparison(items,3),...nodes.slice(start+items.length)];
}

const jobs:Record<string,string[]>={
  '1차 전직':['기본 막대기 강화하기','전직소에서 직업 선택하기'],
  '완전체 정수':['2차부터 필요한 재화','네일라의 퀘스트'],
  '극난도 퀘스트 : 5차 전직':['필요한 정수 줄이기','아틀란티스 신전 찾기'],
};
function jobSteps(title:string,nodes:Block[]):Block[]{
  const captions=jobs[title];
  if(!Array.isArray(captions))return nodes;
  const photos=nodes.flatMap((n,i)=>n.type==='image'?[i]:[]);
  if(photos.length!==captions.length)return nodes;
  let end=nodes.findIndex((n,i)=>i>photos[1] && n.type==='divider');
  if(end===-1)end=nodes.length;
  const panels=photos.map((i,j)=>step(captions[j],nodes.slice(i,photos[j+1]??end)));
  return [...nodes.slice(0,photos[0]),{type:'guide-steps',children:panels},...nodes.slice(end)];
}

// Preserve the original heading nodes and their URLs, including links from global search.
function tabs(nodes:Block[],kind:'book'|'shop'|'dojo'):Block[]{
  const starts=nodes.flatMap((node,i)=>node.type==='heading-two'?[i]:[]);
  if(starts.length<2)return nodes;
  const children:GuidePanel[]=[];
  for(const [i,start] of starts.entries()){
    const heading=nodes[start];
    const title=text(heading);
    if(heading.type!=='heading-two'||!title)return nodes;
    if(kind==='book'&&!/^\d+페이지/.test(title))return nodes;
    if(kind==='dojo'&&!/^\d+층/.test(title))return nodes;
    const body=dense(nodes.slice(start,starts[i+1]??nodes.length));
    if(kind!=='dojo'&&!body.some(n=>n.type==='table'))return nodes;
    if(body.at(-1)?.type==='divider')body.pop();
    children.push({type:'guide-tab',originalHeading:true,title,icon:heading.icon,children:body});
  }
  return [...nodes.slice(0,starts[0]),{type:'guide-tabs',numbered:kind==='book',searchable:true,children}];
}

export function presentDocument(id:number,source:Descendant[]):Descendant[]{
  if(![267,266,329,207,286].includes(id)||!source.every(Element.isElement))return source;
  const nodes=source as Block[];
  if(nodes.some(n=>n.type.startsWith('guide-')))return source;
  const result:Block[]=[];
  const level = (n:Block)=>n.type==='heading-one' || (id===266 && n.type.startsWith('heading-'));
  for(let i=0;i<nodes.length;){
    const heading=nodes[i++];
    result.push(heading);
    if(!level(heading))continue;
    const start=i;
    while(i<nodes.length&&!level(nodes[i]))i++;
    const title=text(heading);
    let body=nodes.slice(start,i);
    if(id===267 && title==='채광')body=instructions(body,true);
    if(id===266)body=title==='전직'?towns(body):jobSteps(title,body);
    if(id===329 && title==='잡화점 이용 방법')body=instructions(body,false);
    if(id===329 && title.replace(/\s/g,'')==='마을별잡화점정리')body=tabs(body,'shop');
    if(id===207 && title==='도감 목록 및 보상')body=tabs(body,'book');
    if(id===286 && title==='층별 몬스터 일람')body=tabs(body,'dojo');
    result.push(...body);
  }
  return result;
}
