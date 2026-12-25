'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Editor, Node, Path, Transforms, type Range } from 'slate';
import { ReactEditor, type RenderElementProps } from 'slate-react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTableColumns, faPlus, faTrashCan, faXmark } from '@fortawesome/free-solid-svg-icons';
import type { ComparisonItem, GuideComparison } from '@/types/slate';
import { Comparison } from '@/components/wiki-render/GuideExtras';
import GuideTextInput from './GuideTextInput';
import HeadingIconSelectModal from './HeadingIconSelectModal';
import { siblings, paragraph } from './helpers/guide';
import { runGuideAction } from './helpers/guideMenu';
import { changeComparisonItems, emptyItem, MAX_COMPARISON_ITEMS, newComparison } from './helpers/comparison';
import { controlKeyDown, IconPickerButton } from './GuideControls';

export function ComparisonButton({editor,selectionRef}:{editor:Editor;selectionRef:React.MutableRefObject<Range|null>}) {
  const add=()=>{
    const selection=editor.selection ?? selectionRef.current;
    let at=[editor.children.length];
    if(selection && Node.has(editor,selection.anchor.path) && Node.has(editor,selection.focus.path)){
      const {path,to}=siblings(editor,selection);
      at=[...path,to+1];
    }
    const block=newComparison();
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
  const change=(i:number,patch:Partial<ComparisonItem>)=>changeComparisonItems(editor,path(),
    items.map((v,j)=>j===i?{...v,...patch}:v));
  function remove(index:number) {
    runGuideAction(editor,{block:element,path:path(),index},'remove');
    ReactEditor.focus(editor);
  }
  const full = items.length >= MAX_COMPARISON_ITEMS;
  return <div {...attributes} data-wiki-block="guide-comparison">
    <div contentEditable={false} className="rd-comparison-edit" onKeyDown={e=>controlKeyDown(editor,e)}>
      <div className="rd-controls rd-group-tools">
        <strong><FontAwesomeIcon icon={faTableColumns}/>수량·조건 비교</strong>
        <button type="button" className="rd-add" disabled={full}
          title={full?'최대 12개까지 추가할 수 있어요':'비교 항목 추가'}
          onClick={()=>changeComparisonItems(editor,path(),[...items,emptyItem()])}>
          <FontAwesomeIcon icon={faPlus}/>항목 추가
        </button>
        <span className="rd-item-count" aria-live="polite">{items.length} / {MAX_COMPARISON_ITEMS}</span>
        <label>한 줄에 <select value={columns} onChange={e=>Transforms.setNodes(editor,
          {columns:Number(e.target.value) as GuideComparison['columns']},{at:path(),voids:true})}>
          {[2,3,4].map(n=><option key={n} value={n}>{n}개</option>)}
        </select></label>
        <button type="button" className="rd-delete" onClick={()=>{
          if(!window.confirm('비교 전체를 삭제할까요?')) return;
          runGuideAction(editor,{block:element,path:path()},'delete');
          ReactEditor.focus(editor);
        }}><FontAwesomeIcon icon={faTrashCan}/>삭제</button>
      </div>
      <div className="rd-item-list">
        {items.map((item,i)=><div className="rd-comparison-line" key={i}>
          <span className="rd-item-index" aria-hidden>{i+1}</span>
          <IconPickerButton label={`항목 ${i+1} 아이콘`} icon={item.icon} onClick={()=>setPicker(i)}/>
          <GuideTextInput multiline aria-label={`항목 ${i+1}`} placeholder="항목 이름" value={item.label} onCommit={label=>change(i,{label})}/>
          <GuideTextInput multiline aria-label={`내용 ${i+1}`} placeholder="비교 내용" value={item.value} onCommit={value=>change(i,{value})}/>
          <button type="button" className="rd-delete" aria-label={`항목 ${i+1} 삭제`} title="항목 삭제" disabled={items.length<=1}
            onClick={()=>remove(i)}><FontAwesomeIcon icon={faXmark}/></button>
        </div>)}
      </div>
      {items.some(item=>item.label || item.value || item.icon) && <Comparison value={element}/>}
      {picker!=null && createPortal(<HeadingIconSelectModal open onClose={()=>setPicker(null)}
        onSubmit={icon=>{change(picker,{icon});setPicker(null)}}/>,document.body)}
    </div>
    {children}
  </div>;
}
