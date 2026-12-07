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
    }}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="3" /><rect x="5" y="8" width="3" height="3" rx=".5" /><path d="M5 15h5M14 15l3-4 3 4" /></svg></button>
    {open && <BannerCardSettingsModal open onClose={close} onSave={value => {
      const range = rangeRef.current?.unref() ?? null; rangeRef.current = null;
      insertBannerRow(editor, range, value); setOpen(false); ReactEditor.focus(editor);
    }} />}
  </>;
}
