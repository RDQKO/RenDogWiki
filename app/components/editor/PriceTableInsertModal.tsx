'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Editor, type Range } from 'slate';
import { ReactEditor } from 'slate-react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCoins } from '@fortawesome/free-solid-svg-icons';
import { insertPriceTable } from './helpers/priceTable';
import PriceItemSelectModal from './PriceItemSelectModal';

export default function PriceTableInsertModal({ editor, selectionRef }: {
  editor: Editor; selectionRef: React.MutableRefObject<Range | null>;
}) {
  const [open, setOpen] = useState(false);
  const saved = useRef<ReturnType<typeof Editor.rangeRef> | null>(null);
  useEffect(() => () => { saved.current?.unref(); }, []);
  const close = () => {
    saved.current?.unref();
    saved.current = null;
    setOpen(false);
  };
  return <>
    <button type="button" className="editor-toolbar-btn" title="시세표 삽입" aria-label="시세표 삽입"
      onMouseDown={e => e.preventDefault()} onClick={() => {
        const selection = editor.selection ?? selectionRef.current;
        saved.current?.unref();
        saved.current = selection ? Editor.rangeRef(editor, selection) : null;
        setOpen(true);
      }}>
      <FontAwesomeIcon icon={faCoins}/>
    </button>
    {open && <PriceItemSelectModal mode="insert" onClose={close} onSelect={items => {
      insertPriceTable(editor, saved.current?.current ?? null, items);
      close();
      ReactEditor.focus(editor);
    }}/>}
  </>;
}
