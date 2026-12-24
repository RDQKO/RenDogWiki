'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Editor, Element, Node, Path, Range, Transforms } from 'slate';
import { ReactEditor, type RenderElementProps } from 'slate-react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFolderPlus, faListOl, faCopy, faPlus, faParagraph, faArrowUp, faArrowDown, faArrowLeft, faArrowRight, faTrashCan, faLayerGroup } from '@fortawesome/free-solid-svg-icons';
import type { GuideGroup, GuidePanel } from '@/types/slate';
import { GuideBody, GuideIcon } from '@/components/wiki-render/GuideReader';
import { addGroup, paragraph, panel, selectedBlocks } from './helpers/guide';
import { runGuideAction } from './helpers/guideMenu';
import { controlKeyDown, IconPickerButton } from './GuideControls';
import GuideTextInput from './GuideTextInput';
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
  const dragging = useRef<number | null>(null);
  const path = () => ReactEditor.findPath(editor,element);
  if ('title' in element) {
    return <PanelEditor {...props} element={element}/>;
  }
  const tabs = element.type === 'guide-tabs';
  const last = element.children.length-1;
  const current = Math.min(last,active);
  function choose(index:number, groupPath=path()) {
    setActive(index);
    const at = [...groupPath,index];
    Transforms.select(editor,Editor.start(editor,at));
  }
  function add() {
    const at = [...path(),last+1];
    Transforms.insertNodes(editor,panel(tabs?'guide-tabs':'guide-steps',last+2),{at});
    choose(last+1,Path.parent(at));
  }
  return <div {...attributes} className="rd-guide rd-guide-edit">
    <div contentEditable={false} className="rd-controls rd-group-tools" onKeyDown={e=>controlKeyDown(editor,e)} onMouseDown={event=>{if((event.target as HTMLElement).closest('button:not([draggable=true])'))event.preventDefault()}}>
      <strong><FontAwesomeIcon icon={tabs?faLayerGroup:faListOl}/>{tabs?'탭':'단계별 설명'}</strong>
      <button type="button" className="rd-add" onClick={add}><FontAwesomeIcon icon={faPlus}/>{tabs?'탭':'단계'} 추가</button>
      {tabs && <label className="rd-search-toggle">
        <input type="checkbox" checked={!!element.searchable}
          onChange={event=>Transforms.setNodes(editor,{searchable:event.target.checked},{at:path()})}/>
        검색 허용
      </label>}
      <button type="button" className="rd-append" onClick={()=>{
        const at = Path.next(path());
        Transforms.insertNodes(editor,paragraph(),{at});
        Transforms.select(editor,Editor.start(editor,at));
        ReactEditor.focus(editor);
      }}><FontAwesomeIcon icon={faParagraph}/>아래에 문단 추가</button>
      {tabs && <div className="rd-editor-tabs">
        {element.children.map((part,i)=><button type="button" key={i} aria-pressed={current===i}
          draggable title="끌어서 탭 순서 변경" onClick={()=>choose(i)}
          onDragStart={event=>{
            event.stopPropagation();
            dragging.current=i;
            event.dataTransfer.effectAllowed='move';
            event.dataTransfer.setData('text/plain',part.title);
          }}
          onDragEnd={()=>{dragging.current=null}}
          onDragOver={event=>{if(dragging.current !== null)event.preventDefault()}}
          onDrop={event=>{
            const from=dragging.current;
            if(from===null)return;
            event.preventDefault();
            event.stopPropagation();
            dragging.current=null;
            if(from===i)return;
            const group=path();
            Transforms.moveNodes(editor,{at:[...group,from],to:[...group,i]});
            choose(i,group);
          }}>
          {element.numbered ? (i+1)+'. ' : <GuideIcon icon={part.icon}/>}{part.title||'탭'}
        </button>)}
      </div>}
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
  function duplicate() {
    const next = Path.next(at);
    const copy: GuidePanel = JSON.parse(JSON.stringify(element));
    copy.title = (copy.title + ' 복사본').slice(0,100);
    Transforms.insertNodes(editor, copy, {at:next});
    if(tab)activate(index+1);
    Transforms.select(editor,Editor.start(editor,next));
  }
  return <div {...attributes} data-accent={element.accent || 'green'} hidden={hidden} className={tab?'rd-guide-panel':'rd-step'}>
    <div contentEditable={false} className="rd-controls rd-panel-tools" ref={ref} id={id} onKeyDown={e=>controlKeyDown(editor,e)}>
      {!tab && <span className="rd-number">{index+1}</span>}
      <IconPickerButton label={tab?'탭 아이콘':'단계 아이콘'} icon={element.icon} onClick={()=>setPicker(true)}/>
      <GuideTextInput aria-label={tab?'탭 소제목':'단계 제목'} placeholder={tab?'탭 소제목':'단계 제목'} maxLength={100} value={element.title} onCommit={title=>update({title})}/>
      <div className="rd-move-pair">
        <button type="button" disabled={index===0} onClick={()=>move(-1)} title={tab?'왼쪽으로 이동':'위로 이동'}>
          <FontAwesomeIcon icon={tab?faArrowLeft:faArrowUp}/>
        </button>
        <button type="button" disabled={index===total-1} onClick={()=>move(1)} title={tab?'오른쪽으로 이동':'아래로 이동'}>
          <FontAwesomeIcon icon={tab?faArrowRight:faArrowDown}/>
        </button>
      </div>
      {tab && <button type="button" onClick={duplicate}><FontAwesomeIcon icon={faCopy}/>탭 복제</button>}
      <button type="button" className="rd-delete" onClick={()=>{
        if (!window.confirm('내용까지 삭제할까요?')) return;
        const focus = runGuideAction(editor,{block:count,path:parent,index},'remove');
        if (tab && focus && Path.isChild(focus,parent)) activate(focus[focus.length-1]);
        ReactEditor.focus(editor);
      }}><FontAwesomeIcon icon={faTrashCan}/>삭제</button>
      {!tab && <div className="rd-step-tools">
        <label>본문 배치
          <select value={element.layout || 'auto'} onChange={e=>update({layout:e.target.value as GuidePanel['layout']})}>
            <option value="auto">자동</option>
            <option value="horizontal">가로</option>
            <option value="vertical">세로</option>
          </select>
        </label>
        <label>번호 색상
          <select value={element.accent || 'green'} onChange={e=>update({accent:e.target.value as GuidePanel['accent']})}>
            <option value="green">초록</option><option value="blue">파랑</option>
            <option value="violet">보라</option><option value="amber">주황</option><option value="rose">분홍</option>
          </select>
        </label>
      </div>}
      {!tab && element.children.map((item,i)=>item.type==='image' && <label key={i} className="rd-edit-caption">
        사진 설명
        <GuideTextInput placeholder="선택 사항" maxLength={120} value={item.caption || ''}
          onCommit={caption=>Transforms.setNodes(editor,{caption},{at:[...ReactEditor.findPath(editor,element),i]})}/>
      </label>)}
      {picker && createPortal(<HeadingIconSelectModal open onClose={()=>setPicker(false)} onSubmit={icon=>{update({icon});setPicker(false)}}/>,document.body)}
    </div>
    <GuideBody panel={element} editing>{children}</GuideBody>
  </div>
}
