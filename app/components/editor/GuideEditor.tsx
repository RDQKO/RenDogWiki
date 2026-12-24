'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Editor, Element, Node, Path, Range, Transforms } from 'slate';
import { ReactEditor, type RenderElementProps } from 'slate-react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFolderPlus, faListOl, faCopy } from '@fortawesome/free-solid-svg-icons';
import type { GuideGroup, GuidePanel } from '@/types/slate';
import { GuideIcon } from '@/components/wiki-render/GuideReader';
import { addGroup, paragraph, panel, selectedBlocks } from './helpers/guide';
import HeadingIconSelectModal from './HeadingIconSelectModal';

export function GuideButtons({editor,selectionRef}:{editor:Editor;selectionRef:React.MutableRefObject<Range|null>}) {
  const insert = (type:GuideGroup['type']) => {
    addGroup(editor,type,editor.selection ?? selectionRef.current);
    ReactEditor.focus(editor);
  };
  return <div className="rd-guide-tools" onMouseDown={event=>event.preventDefault()}>
    <button type="button" className="editor-toolbar-btn" title="단계별 설명 추가" onClick={()=>insert('guide-steps')}><FontAwesomeIcon icon={faListOl}/> 단계</button>
    <button type="button" className="editor-toolbar-btn" title="탭 박스 추가" onClick={()=>insert('guide-tabs')}><FontAwesomeIcon icon={faFolderPlus}/> 탭</button>
    <button type="button" className="editor-toolbar-btn" title="드래그한 여러 요소 전체 복사" aria-label="선택 요소 복사"
      onClick={()=>{
        if (!selectedBlocks(editor).length) { window.alert('두 개 이상의 문단이나 요소를 드래그해 주세요.'); return; }
        ReactEditor.focus(editor);
        if (!document.execCommand('copy')) window.alert('Ctrl+C로 복사해 주세요.');
      }}><FontAwesomeIcon icon={faCopy}/></button>
  </div>;
}

type Props = RenderElementProps & { editor: Editor; element: GuideGroup | GuidePanel };
const SelectedTab = React.createContext({index:0,activate:(_index:number)=>{}});
export function GuideEditor(props: Props) {
  const {element,editor,attributes,children} = props;
  const [active,setActive] = useState(0);
  const path = () => ReactEditor.findPath(editor,element);
  if ('title' in element) {
    return <PanelEditor {...props} element={element}/>;
  }
  const tabs = element.type === 'guide-tabs';
  const last = element.children.length-1;
  const current = Math.min(last,active);
  function choose(index:number) {
    setActive(index);
    const at = [...path(),index];
    Transforms.select(editor,Editor.start(editor,at));
  }
  function add() {
    const at = [...path(),last+1];
    Transforms.insertNodes(editor,panel(tabs?'guide-tabs':'guide-steps',last+2),{at});
    choose(last+1);
  }
  return <div {...attributes} className="rd-guide rd-guide-edit">
    <div contentEditable={false} className="rd-controls" onMouseDown={event=>{if((event.target as HTMLElement).closest('button'))event.preventDefault()}}>
      {tabs && element.children.map((part,i)=><button type="button" key={i} aria-pressed={current===i} onClick={()=>choose(i)}><GuideIcon icon={part.icon}/>{part.title||'탭'}</button>)}
      <button type="button" onClick={add}>＋ {tabs?'탭':'단계'} 추가</button>
      {tabs && (['numbered','searchable'] as const).map(key=><label key={key}>
        <input type="checkbox" checked={!!element[key]} onChange={event=>Transforms.setNodes(editor,{[key]:event.target.checked},{at:path()})}/>
        {key==='numbered'?'번호 표시':'전체 탭 검색'}
      </label>)}
      <button type="button" onClick={()=>{
        const at = Path.next(path());
        Transforms.insertNodes(editor,paragraph(),{at});
        Transforms.select(editor,Editor.start(editor,at));
        ReactEditor.focus(editor);
      }}>아래에 문단 추가</button>
    </div>
    <SelectedTab.Provider value={{index:current,activate:setActive}}>{children}</SelectedTab.Provider>
  </div>;
}

function PanelEditor({element,editor,attributes,children}: Props & {element:GuidePanel}) {
  const [picker,setPicker] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const {index:selected,activate} = React.useContext(SelectedTab);
  const at = ReactEditor.findPath(editor,element);
  const parent = Path.parent(at);
  const index = at[at.length-1];
  const count = Node.get(editor,parent) as GuideGroup;
  const tab = element.type==='guide-tab';
  const total = count.children.length;
  const hidden = tab && index!==selected;
  const update = (props:Partial<GuidePanel>)=>Transforms.setNodes(editor,props,{at:ReactEditor.findPath(editor,element)});
  let id:string|undefined;
  if(tab) {
    let ordinal=0;
    for(const [n] of Node.elements(editor)) {
      if(n===element)break;
      if(Element.isElement(n)&&n.type==='guide-tab')ordinal++;
    }
    id='rd-editor-tab-'+ordinal;
  }
  useEffect(()=>{
    const el=ref.current?.parentElement;
    if(!el)return;
    const show = ()=>{
      if(!hidden)return;
      activate(index);
    };
    el.addEventListener('rdwiki:edit-panel',show);
    return ()=>el.removeEventListener('rdwiki:edit-panel',show);
  },[hidden,index,activate]);
  function move(delta:number) {
    const to=[...parent,index+delta];
    Transforms.moveNodes(editor,{at,to});
    if(tab)activate(index+delta);
  }
  return <div {...attributes} hidden={hidden} className={tab?'rd-guide-panel':'rd-step'}>
    <div contentEditable={false} className="rd-controls" ref={ref} id={id} onKeyDown={event=>event.stopPropagation()}>
      {!tab && <span className="rd-number">{index+1}</span>}
      <button type="button" aria-label="아이콘 선택" onClick={()=>setPicker(true)}>{element.icon?<GuideIcon icon={element.icon}/>:'아이콘'}</button>
      <input aria-label={tab?'탭 소제목':'단계 제목'} maxLength={100} value={element.title} onChange={event=>update({title:event.target.value})}/>
      <button type="button" disabled={index===0} onClick={()=>move(-1)} title="앞으로 이동">←</button>
      <button type="button" disabled={index===total-1} onClick={()=>move(1)} title="뒤로 이동">→</button>
      <button type="button" onClick={()=>{
        if (window.confirm('내용까지 삭제할까요?')) Transforms.removeNodes(editor,{at:total===1?parent:at});
      }}>삭제</button>
      {picker && createPortal(<HeadingIconSelectModal open onClose={()=>setPicker(false)} onSubmit={icon=>{update({icon});setPicker(false)}}/>,document.body)}
    </div>
    <div className="rd-guide-body">{children}</div>
  </div>
}
