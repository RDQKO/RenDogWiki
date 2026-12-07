'use client';

import React, { useRef, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Editor } from 'slate';
import { ReactEditor, useReadOnly, useSelected, type RenderElementProps } from 'slate-react';
import type { BannerCardRowElement } from '@/types/slate';
import BannerCardRow from '@/components/wiki-render/banner/BannerCardRow';
import CollapsibleIcon from '@/components/wiki-render/collapsible/CollapsibleIcon';
import BannerCardSettingsModal from '../../BannerCardSettingsModal';
import { manageBannerRow, updateBannerRow } from '../../helpers/bannerCards';
import styles from './bannerCardEditor.module.css';

export default function BannerCardEditorAdapter({ attributes, children, element, editor }: RenderElementProps & { element: BannerCardRowElement; editor: Editor }) {
  const readOnly = useReadOnly(), selected = useSelected();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const pathRef = useRef<ReturnType<typeof Editor.pathRef> | null>(null);
  useEffect(() => () => { pathRef.current?.unref(); }, []);
  const close = () => { pathRef.current?.unref(); pathRef.current = null; setOpen(false); };
  useEffect(() => {
    if (!menu) return;
    const closeMenu = (restoreFocus = false) => {
      pathRef.current?.unref(); pathRef.current = null; setMenu(null);
      if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
    };
    const rect = menuRef.current?.getBoundingClientRect();
    if (rect) {
      const x = Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8));
      const y = Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 8));
      if (x !== menu.x || y !== menu.y) { setMenu({ x, y }); return; }
    }
    menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    const outside = (event: Event) => { if (!menuRef.current?.contains(event.target as Node)) closeMenu(); };
    const resize = () => closeMenu();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Tab') {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); }
        closeMenu(true); return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
      items[next]?.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('scroll', outside, true);
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('scroll', outside, true);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', key);
    };
  }, [menu]);
  const openMenu = (target: HTMLElement, x: number, y: number) => {
    pathRef.current?.unref(); pathRef.current = Editor.pathRef(editor, ReactEditor.findPath(editor, element));
    triggerRef.current = target;
    setMenu({ x: Math.max(8, Math.min(x, window.innerWidth - 232)), y: Math.max(8, Math.min(y, window.innerHeight - 190)) });
  };
  const settings = () => { setMenu(null); setOpen(true); };
  const manage = (action: 'duplicate' | 'paragraph' | 'delete' | 'swap') => {
    const at = pathRef.current?.unref(); pathRef.current = null; setMenu(null);
    if (at) { manageBannerRow(editor, at, action); ReactEditor.focus(editor); }
  };
  return <div {...attributes} className={styles.block} data-selected={selected && !readOnly} data-banner-card-editor
    tabIndex={readOnly ? undefined : 0} aria-label={readOnly ? undefined : '배너 링크 카드'} aria-haspopup={readOnly ? undefined : 'menu'} aria-expanded={readOnly ? undefined : !!menu}
    onContextMenu={event => {
      // Modal/menu portals bubble through React; only the actual card opens its menu.
      if (readOnly || open || !event.currentTarget.contains(event.target as Node)) return;
      event.preventDefault(); event.stopPropagation(); openMenu(event.currentTarget, event.clientX, event.clientY);
    }}
    onKeyDown={event => {
      if (readOnly || open || event.target !== event.currentTarget || !(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) return;
      event.preventDefault(); event.stopPropagation();
      const rect = event.currentTarget.getBoundingClientRect(); openMenu(event.currentTarget, rect.left + 12, rect.bottom);
    }}>
    <div contentEditable={false}><BannerCardRow value={element} clickable={false} /></div>
    {children}
    {!readOnly && menu && createPortal(<div ref={menuRef} className={styles.menu} role="menu" aria-label="배너 카드 메뉴" contentEditable={false} style={{ left: menu.x, top: menu.y }}
      onMouseDown={event => event.preventDefault()} onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }}>
      <button type="button" role="menuitem" onClick={settings}><CollapsibleIcon name="pencil" />카드 설정</button>
      {element.columns === 2 && element.cards?.length === 2 && <button type="button" role="menuitem" onClick={() => manage('swap')}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4" /></svg>두 카드 위치 바꾸기</button>}
      <button type="button" role="menuitem" onClick={() => manage('duplicate')}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></svg>복제</button>
      <button type="button" role="menuitem" onClick={() => manage('paragraph')}><CollapsibleIcon name="text-add" />아래에 빈 문단 생성</button>
      <div className={styles.separator} role="separator" />
      <button type="button" role="menuitem" className={styles.remove} onClick={() => manage('delete')}><CollapsibleIcon name="trash" />삭제</button>
    </div>, document.body)}
    {!readOnly && open && <BannerCardSettingsModal open initial={element} editing onClose={close} onSave={value => {
      const at = pathRef.current?.unref(); pathRef.current = null;
      if (at) updateBannerRow(editor, at, value);
      setOpen(false); ReactEditor.focus(editor);
    }} />}
  </div>;
}
