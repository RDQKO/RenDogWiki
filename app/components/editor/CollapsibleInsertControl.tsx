'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Editor, Range } from 'slate';
import { ReactEditor } from 'slate-react';
import CollapsibleSettingsModal from './CollapsibleSettingsModal';
import { wrapInCollapsible } from './helpers/collapsible';

export default function CollapsibleInsertControl({ editor, selectionRef }: {
  editor: Editor; selectionRef: React.MutableRefObject<Range | null>;
}) {
  const [open, setOpen] = useState(false);
  const rangeRef = useRef<ReturnType<typeof Editor.rangeRef> | null>(null);
  useEffect(() => () => { rangeRef.current?.unref(); }, []);
  const close = () => { rangeRef.current?.unref(); rangeRef.current = null; setOpen(false); };
  return <>
    <button type="button" className="editor-toolbar-btn" title="선택 영역을 펼침·접힘으로 묶기" aria-label="펼침·접힘 영역 추가"
      onMouseDown={event => event.preventDefault()} onClick={() => {
        const selection = editor.selection ?? selectionRef.current;
        rangeRef.current?.unref();
        rangeRef.current = selection ? Editor.rangeRef(editor, selection) : null;
        setOpen(true);
      }}><svg aria-hidden="true" focusable="false" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16M4 20h16m-8-3V7m-4 4 4-4 4 4m-8 2 4 4 4-4" /></svg></button>
    <CollapsibleSettingsModal open={open} onClose={close} onSave={options => {
      const selection = rangeRef.current?.unref() ?? null;
      rangeRef.current = null;
      wrapInCollapsible(editor, selection, options);
      setOpen(false);
      ReactEditor.focus(editor);
    }} />
  </>;
}
