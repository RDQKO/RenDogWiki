'use client';

import React, { useRef, useState, useEffect } from 'react';
import { Editor } from 'slate';
import { ReactEditor, useReadOnly, useSelected, type RenderElementProps } from 'slate-react';
import type { BannerCardRowElement } from '@/types/slate';
import BannerCardRow from '@/components/wiki-render/banner/BannerCardRow';
import BannerCardSettingsModal from '../../BannerCardSettingsModal';
import { manageBannerRow, updateBannerRow } from '../../helpers/bannerCards';
import styles from './bannerCardEditor.module.css';

export default function BannerCardEditorAdapter({ attributes, children, element, editor }: RenderElementProps & { element: BannerCardRowElement; editor: Editor }) {
  const readOnly = useReadOnly(), selected = useSelected();
  const [open, setOpen] = useState(false);
  const pathRef = useRef<ReturnType<typeof Editor.pathRef> | null>(null);
  useEffect(() => () => { pathRef.current?.unref(); }, []);
  const close = () => { pathRef.current?.unref(); pathRef.current = null; setOpen(false); };
  const settings = () => {
    pathRef.current?.unref(); pathRef.current = Editor.pathRef(editor, ReactEditor.findPath(editor, element)); setOpen(true);
  };
  return <div {...attributes} className={styles.block} data-selected={selected && !readOnly} data-banner-card-editor
    onContextMenu={e => { if (!readOnly && !open) { e.preventDefault(); e.stopPropagation(); settings(); } }}>
    <div contentEditable={false}>
      <BannerCardRow value={element} clickable={false} />
      {!readOnly && <div className={styles.actions} role="group" aria-label="배너 카드 관리" onMouseDown={e => e.preventDefault()}>
        <button type="button" onClick={settings}>카드 설정</button>
        <button type="button" onClick={() => manageBannerRow(editor, ReactEditor.findPath(editor, element), 'duplicate')}>복제</button>
        <button type="button" onClick={() => { manageBannerRow(editor, ReactEditor.findPath(editor, element), 'paragraph'); ReactEditor.focus(editor); }}>아래에 문단</button>
        <button type="button" className={styles.remove} onClick={() => manageBannerRow(editor, ReactEditor.findPath(editor, element), 'delete')}>삭제</button>
      </div>}
    </div>
    {children}
    {!readOnly && open && <BannerCardSettingsModal open initial={element} editing onClose={close} onSave={value => {
      const at = pathRef.current?.unref(); pathRef.current = null;
      if (at) updateBannerRow(editor, at, value);
      setOpen(false); ReactEditor.focus(editor);
    }} />}
  </div>;
}
