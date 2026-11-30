'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Editor, Node, Path, Range, Transforms } from 'slate';
import { ReactEditor, type RenderElementProps } from 'slate-react';
import type { CollapsibleElement } from '@/types/slate';
import CollapsibleSettingsModal from '../../CollapsibleSettingsModal';
import { unwrapCollapsible } from '../../helpers/collapsible';
import styles from '@/components/wiki-render/collapsible/Collapsible.module.css';
import CollapsibleIcon from '@/components/wiki-render/collapsible/CollapsibleIcon';

export default function CollapsibleEditorAdapter({ attributes, children, element, editor }: RenderElementProps & {
  element: CollapsibleElement; editor: Editor;
}) {
  const [expanded, setExpanded] = useState(true);
  const [settings, setSettings] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const bodyId = useId();
  const path = () => ReactEditor.findPath(editor, element);
  const toggle = () => {
    // Move Slate's selection out of a region before hiding its editable descendants.
    if (expanded && editor.selection) {
      const at = path();
      const selection = editor.selection;
      if (Range.includes(Editor.range(editor, at), selection.anchor) || Range.includes(Editor.range(editor, at), selection.focus)) Transforms.deselect(editor);
    }
    setExpanded(!expanded);
  };
  useEffect(() => {
    if (!menu) return;
    const rect = menuRef.current?.getBoundingClientRect();
    if (rect) {
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
      const x = Math.max(8, Math.min(menu.x, viewportWidth - rect.width - 8));
      const y = Math.max(8, Math.min(menu.y, viewportHeight - rect.height - 8));
      if (x !== menu.x || y !== menu.y) { setMenu({ x, y }); return; }
    }
    const close = () => setMenu(null);
    const scroll = (event: Event) => { if (!menuRef.current?.contains(event.target as globalThis.Node)) close(); };
    const outside = (event: MouseEvent) => { if (!menuRef.current?.contains(event.target as globalThis.Node)) close(); };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const buttons = Array.from(menuRef.current?.querySelectorAll('button') ?? []);
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[(index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length]?.focus();
      }
    };
    document.addEventListener('mousedown', outside, true);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', outside, true);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', key);
    };
  }, [menu]);
  const openMenu = (x: number, y: number) => setMenu({ x: Math.max(8, Math.min(x, window.innerWidth - 268)), y: Math.max(8, y) });
  const act = (action: () => void) => { action(); setMenu(null); };
  const insertAfter = () => {
    const at = Path.next(path());
    Transforms.insertNodes(editor, { type: 'paragraph', children: [{ text: '' }] }, { at });
    Transforms.select(editor, Editor.start(editor, at));
    ReactEditor.focus(editor);
  };
  return <div {...attributes} className={styles.region} data-wiki-collapsible="edit" data-expanded={expanded}
    onContextMenu={event => {
      if (event.defaultPrevented) return;
      event.preventDefault(); event.stopPropagation(); openMenu(event.clientX, event.clientY);
    }}>
    <div className={styles.editorHeader} contentEditable={false}
      onContextMenu={event => { event.preventDefault(); event.stopPropagation(); openMenu(event.clientX, event.clientY); }}>
      <button type="button" className={styles.editorToggle} onMouseDown={event => event.preventDefault()} onClick={toggle}
        aria-expanded={expanded} aria-controls={bodyId} aria-label={expanded ? '편집 영역 접기' : '편집 영역 펼치기'}>
        <CollapsibleIcon name="chevron" className={styles.chevron} />
        <span className={styles.label}>{String(element.title ?? '').trim() || '제목'}</span>
      </button>
      <span className={styles.hint} title="독자가 문서를 처음 열었을 때 표시되는 상태">{element.defaultOpen !== false ? '펼침' : '접힘'}</span>
      <button type="button" className={styles.menuTrigger} aria-label="펼침·접힘 영역 메뉴" title="영역 관리" aria-haspopup="menu" aria-expanded={!!menu}
        onMouseDown={event => event.preventDefault()}
        onClick={event => { const rect = event.currentTarget.getBoundingClientRect(); openMenu(rect.left, rect.bottom + 6); }}><CollapsibleIcon name="more" /></button>
    </div>
    <div id={bodyId} className={styles.body} hidden={!expanded}>{children}</div>
    {menu && createPortal(<div ref={menuRef} className={styles.menu} role="menu" aria-label="펼침·접힘 영역 관리" style={{ left: menu.x, top: menu.y }}
      onContextMenu={event => event.preventDefault()}>
      <div className={styles.menuHeading} aria-hidden="true">접기·펼치기 영역</div>
      <button type="button" role="menuitem" autoFocus onClick={() => act(() => setSettings(true))}><CollapsibleIcon name="pencil" />제목 변경</button>
      <button type="button" role="menuitem" onClick={() => act(() => Transforms.setNodes(editor, { defaultOpen: element.defaultOpen === false }, { at: path() }))}><CollapsibleIcon name="eye" />기본 상태를 {element.defaultOpen === false ? '펼침' : '접힘'}으로</button>
      <div className={styles.separator} role="separator" />
      <button type="button" role="menuitem" onClick={() => act(insertAfter)}><CollapsibleIcon name="text-add" />아래에 빈 문단 생성</button>
      <button type="button" role="menuitem" onClick={() => act(() => unwrapCollapsible(editor, path()))}><CollapsibleIcon name="unwrap" />영역 해제 (내용 유지)</button>
      <div className={styles.separator} role="separator" />
      <button type="button" role="menuitem" className={styles.danger} onClick={() => act(() => {
        Editor.withoutNormalizing(editor, () => {
          Transforms.removeNodes(editor, { at: path() });
          if (!editor.children.length) Transforms.insertNodes(editor, { type: 'paragraph', children: [{ text: '' }] }, { at: [0] });
        });
      })}><CollapsibleIcon name="trash" />영역과 내용 삭제</button>
    </div>, document.body)}
    <CollapsibleSettingsModal open={settings} initial={element} titleOnly onClose={() => setSettings(false)} onSave={({ title }) => {
      const at = path();
      if (Node.has(editor, at)) Transforms.setNodes(editor, { title }, { at });
      setSettings(false);
    }} />
  </div>;
}
