'use client';

import React from 'react';
import type { Editor } from 'slate';
import { HistoryEditor } from 'slate-history';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faImage } from '@fortawesome/free-solid-svg-icons';
import { GuideIcon } from '@/components/wiki-render/GuideReader';
import '@/wiki/css/guideEditor.css';

export function IconPickerButton({icon, label, onClick}: {icon?:string; label:string; onClick:()=>void}) {
  const action = label + (icon ? ' 변경' : ' 추가');
  return <button type="button" className="rd-pick-icon" aria-label={action} title={action} onClick={onClick}>
    {icon ? <GuideIcon icon={icon}/> : <FontAwesomeIcon icon={faImage}/>}
  </button>;
}

// Controls live inside contentEditable=false. Preserve native text/IME undo,
// but route shortcuts on buttons and selects back to the document history.
export function controlKeyDown(editor: Editor, event: React.KeyboardEvent<HTMLElement>) {
  event.stopPropagation();
  if (event.nativeEvent.isComposing || event.defaultPrevented || event.altKey ||
      !(event.ctrlKey || event.metaKey) || !HistoryEditor.isHistoryEditor(editor)) return;
  if ((event.target as HTMLElement).closest('input:not([type=checkbox]),textarea,[role=dialog]')) return;
  const key = event.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  event.preventDefault();
  if (key === 'y' || event.shiftKey) HistoryEditor.redo(editor);
  else HistoryEditor.undo(editor);
}
