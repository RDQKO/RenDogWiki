'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Editor, Range } from 'slate';
import { ReactEditor } from 'slate-react';
import BannerCardSettingsModal from './BannerCardSettingsModal';
import { insertBannerRow } from './helpers/bannerCards';

export default function BannerCardInsertControl({ editor, selectionRef }: {
  editor: Editor; selectionRef: React.MutableRefObject<Range | null>;
}) {
  const [open, setOpen] = useState(false);
  const rangeRef = useRef<ReturnType<typeof Editor.rangeRef> | null>(null);
  useEffect(() => () => { rangeRef.current?.unref(); }, []);
  const close = () => { rangeRef.current?.unref(); rangeRef.current = null; setOpen(false); };
  return <>
    <button type="button" className="editor-toolbar-btn" title="배너 링크 카드 추가" aria-label="배너 링크 카드 추가" onMouseDown={e => e.preventDefault()} onClick={() => {
      const range = editor.selection ?? selectionRef.current;
      rangeRef.current?.unref(); rangeRef.current = range ? Editor.rangeRef(editor, range) : null; setOpen(true);
    }}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="2" y="4" width="20" height="16" rx="3" /><path d="M5 9h5M5 13h7M15 7l4 4-4 5" /></svg><span>배너 카드</span></button>
    {open && <BannerCardSettingsModal open onClose={close} onSave={value => {
      const range = rangeRef.current?.unref() ?? null; rangeRef.current = null;
      insertBannerRow(editor, range, value); setOpen(false); ReactEditor.focus(editor);
    }} />}
  </>;
}
