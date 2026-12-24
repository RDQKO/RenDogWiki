'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Editor, Node, Path, Transforms, type Range } from 'slate';
import { ReactEditor, type RenderElementProps } from 'slate-react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTableColumns } from '@fortawesome/free-solid-svg-icons';
import type { ComparisonItem, GuideComparison } from '@/types/slate';
import { Comparison } from '@/components/wiki-render/GuideExtras';
import GuideTextInput from './GuideTextInput';
import HeadingIconSelectModal from './HeadingIconSelectModal';
import { siblings, paragraph } from './helpers/guide';

const emptyItem = ():ComparisonItem => ({ label:'',value:'' });

export function ComparisonButton({editor,selectionRef}:{editor:Editor;selectionRef:React.MutableRefObject<Range|null>}) {
  const add=()=>{
    const selection=editor.selection ?? selectionRef.current;
    let at=[editor.children.length];
    if(selection && Node.has(editor,selection.anchor.path) && Node.has(editor,selection.focus.path)){
      const {path,to}=siblings(editor,selection);
      at=[...path,to+1];
    }
    const block:GuideComparison={type:'guide-comparison',items:Array.from({length:4},emptyItem),columns:4,children:[{text:''}]};
    Editor.withoutNormalizing(editor,()=>{
      Transforms.insertNodes(editor,[block,paragraph()],{at});
      Transforms.select(editor,Editor.start(editor,Path.next(at)));
    });
    ReactEditor.focus(editor);
  };
  return <button type="button" className="editor-toolbar-btn rd-comparison-btn" title="수량·조건 비교 추가"
    onMouseDown={e=>e.preventDefault()} onClick={add}><FontAwesomeIcon icon={faTableColumns}/> 비교</button>;
}

type Props=RenderElementProps & {editor: Editor; element: GuideComparison};
export function ComparisonEditor({editor,attributes,element,children}:Props){
  const [picker,setPicker]=useState<number|null>(null);
  const {columns,items}=element;
  const path=()=>ReactEditor.findPath(editor,element);
  const update=(props:Partial<GuideComparison>)=>Transforms.setNodes(editor,props,{at:path()});
  const change=(i:number,patch:Partial<ComparisonItem>)=>update({items:items.map((v,j)=>j===i?{...v,...patch}:v)});
  return <div {...attributes}>
    <div contentEditable={false} className="rd-comparison-edit" onKeyDown={event=>event.stopPropagation()}>
      <div className="rd-controls">
        <b>수량·조건 비교</b>
        <label>한 줄에 <select value={columns} onChange={e=>update({columns:Number(e.target.value) as GuideComparison['columns']})}>
          {[2,3,4].map(n=><option key={n} value={n}>{n}개</option>)}
        </select></label>
        <button type="button" onClick={()=>update({items:[...items,emptyItem()]})}>＋ 항목</button>
        <button type="button" onClick={()=>{if(window.confirm('비교 전체를 삭제할까요?'))Transforms.removeNodes(editor,{at:path()})}}>비교 삭제</button>
      </div>
      {items.map((item,i)=><div className="rd-comparison-line" key={i}>
        <button type="button" onClick={()=>setPicker(i)}>아이콘 {i+1}</button>
        <GuideTextInput aria-label={`항목 ${i+1}`} placeholder="입장권 1개" value={item.label} onCommit={label=>change(i,{label})}/>
        <GuideTextInput aria-label={`내용 ${i+1}`} placeholder="소형 광물" value={item.value} onCommit={value=>change(i,{value})}/>
        <button type="button" aria-label={`항목 ${i+1} 삭제`} disabled={items.length<=1}
          onClick={()=>update({items:items.filter((_,j)=>j!==i)})}>×</button>
      </div>)}
      <Comparison value={element}/>
      {picker!=null && createPortal(<HeadingIconSelectModal open onClose={()=>setPicker(null)}
        onSubmit={icon=>{change(picker,{icon});setPicker(null)}}/>,document.body)}
    </div>
    {children}
  </div>;
}
