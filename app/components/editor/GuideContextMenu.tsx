'use client';

import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Editor, Element as SlateElement, Node, Path, Range } from 'slate';
import { ReactEditor } from 'slate-react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowDown, faArrowLeft, faArrowRight, faArrowUp, faCopy, faEraser,
  faMagnifyingGlass, faParagraph, faPlus, faTrashCan,
} from '@fortawesome/free-solid-svg-icons';
import { flattenCollapsibleBlocks } from '@/wiki/lib/collapsible';
import { runGuideAction, type GuideAction, type GuideTarget } from './helpers/guideMenu';
import { MAX_COMPARISON_ITEMS } from './helpers/comparison';
import { writeTableClipboardData } from './helpers/tableClipboard';
import styles from './GuideContextMenu.module.css';

type OpenMenu = GuideTarget & { x: number; y: number };

function indexOfRow(target: Element, selector: string) {
  const row = target.closest(selector);
  if (!row?.parentElement) return;
  const rows = Array.from(row.parentElement.children).filter(sibling => sibling.matches(selector));
  return rows.indexOf(row);
}

function targetAt(editor: Editor, target: Element): GuideTarget | undefined {
  const host = target.closest<HTMLElement>('[data-slate-node="element"]');
  if (!host || !target.closest('.rd-guide-edit,.rd-comparison-edit')) return;
  const node = ReactEditor.toSlateNode(editor, host);
  if (!SlateElement.isElement(node)) return;
  let path = ReactEditor.findPath(editor, node);
  let index: number | undefined;
  if (node.type === 'guide-comparison') {
    index = indexOfRow(target, '.rd-comparison-line, .rd-comparison > div');
    return { block: node, path, index };
  }

  // Only plain paragraphs directly inside a panel delegate to it. Nested tables,
  // images, links and other blocks retain their own context menus.
  if (node.type === 'paragraph') {
    if (editor.selection && Range.isExpanded(editor.selection)) return;
    path = Path.parent(path);
  }
  const clicked = Node.get(editor, path);
  if (!SlateElement.isElement(clicked)) return;
  if (clicked.type === 'guide-tab' || clicked.type === 'guide-step') {
    index = path[path.length - 1];
    path = Path.parent(path);
  } else if (clicked.type === 'guide-tabs') {
    index = indexOfRow(target, '.rd-editor-tabs button[draggable="true"]');
  }
  const block = Node.get(editor, path);
  if (SlateElement.isElement(block) && (block.type === 'guide-steps' || block.type === 'guide-tabs')) {
    return { block, path, index };
  }
}

async function copyBlock({ block }: GuideTarget) {
  const plainText = Array.from(flattenCollapsibleBlocks([block]), node => Node.string(node)).join('\n');
  const slateFragment = window.btoa(encodeURIComponent(JSON.stringify([block])));
  const html = document.createElement('div');
  html.dataset.slateFragment = slateFragment;
  html.textContent = plainText;
  await writeTableClipboardData({ plainText, html: html.outerHTML, slateFragment });
}

export function useGuideContextMenu(editor: Editor) {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const close = useCallback(() => setMenu(null), []);
  const onMouseDownCapture = (event: React.MouseEvent<HTMLElement>) => {
    const target = event.target;
    // Don't let Slate move the selection back to the last focused block.
    if (event.button === 2 && target instanceof Element && event.currentTarget.contains(target)
      && target.closest('.rd-controls,.rd-comparison-edit')
      && !target.closest('input,textarea,select,a,[role="dialog"]')) event.preventDefault();
  };
  const onContextMenuCapture = (event: React.MouseEvent<HTMLElement>) => {
    const target = event.target;
    if (event.defaultPrevented || !(target instanceof Element) || !event.currentTarget.contains(target)) return;
    if (target.closest('input,textarea,select,a,[role="dialog"]')) {
      // Let the browser own input copy/paste even inside a collapsible container.
      if (target.closest('.rd-controls,.rd-comparison-line')) event.stopPropagation();
      return;
    }
    const clicked = targetAt(editor, target);
    if (!clicked) return;
    event.preventDefault();
    event.stopPropagation();
    setMenu({ ...clicked, x: event.clientX, y: event.clientY });
  };
  return {
    onMouseDownCapture,
    onContextMenuCapture,
    popup: menu && createPortal(
      <GuideMenu editor={editor} menu={menu} close={close} />, document.body,
    ),
  };
}

function GuideMenu({ editor, menu, close }: { editor: Editor; menu: OpenMenu; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { block, index } = menu;
  const tabs = block.type === 'guide-tabs';
  const compare = block.type === 'guide-comparison';
  const name = compare ? '비교' : tabs ? '탭 박스' : '단계별 설명';
  const unit = compare ? '항목' : tabs ? '탭' : '단계';
  const count = compare ? block.items.length : block.children.length;
  const title = index == null ? name : compare ? block.items[index]?.label : block.children[index]?.title;
  const removeBlock = index == null || (!compare && count === 1);

  useLayoutEffect(() => {
    const el = ref.current!;
    const rect = el.getBoundingClientRect();
    el.style.left = Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8)) + 'px';
    el.style.top = Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 8)) + 'px';
    el.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
    const outside = (event: Event) => { if (!el.contains(event.target as globalThis.Node)) close(); };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('wheel', outside, true);
    window.addEventListener('touchmove', outside, true);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('wheel', outside, true);
      window.removeEventListener('touchmove', outside, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [menu, close]);

  function keyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close();
      ReactEditor.focus(editor);
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const all = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
    const current = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1
      : (current + (event.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length;
    all[next]?.focus();
  }

  function act(action: GuideAction | 'copy') {
    close();
    if (action === 'copy') {
      void copyBlock(menu).catch(() => window.alert('복사하지 못했어요. 클립보드 권한을 확인해 주세요.'));
    } else {
      if (action === 'delete' && !window.confirm(name + ' 전체를 삭제할까요?')) return;
      if (action === 'remove' && !compare && !window.confirm('이 ' + unit + '의 내용까지 삭제할까요?')) return;
      const focus = runGuideAction(editor, menu, action);
      if (tabs && focus && Path.isChild(focus, menu.path)) {
        // The same event as an editor-outline jump reveals the new/relocated tab.
        const panel = Node.get(editor, focus);
        requestAnimationFrame(() => {
          if (Node.has(editor, focus) && Node.get(editor, focus) === panel) {
            ReactEditor.toDOMNode(editor, panel).dispatchEvent(
              new CustomEvent('rdwiki:edit-panel', { bubbles: true }),
            );
          }
        });
      }
    }
    ReactEditor.focus(editor);
  }

  const item = (action: GuideAction | 'copy', icon: typeof faCopy, label: string, disabled = false) =>
    <button type="button" role="menuitem" tabIndex={-1} onClick={() => act(action)} disabled={disabled}
      data-danger={action === 'delete' || action === 'remove'}>
      <FontAwesomeIcon icon={icon} fixedWidth />{label}
    </button>;
  return <div ref={ref} className={styles.menu} role="menu" aria-label={name + ' 메뉴'}
    onContextMenu={event => event.preventDefault()} onKeyDown={keyDown}>
    <div className={styles.heading}>{title || unit + ' ' + (Number(index) + 1)}</div>
    {item('add', faPlus, (index == null ? '' : tabs ? '오른쪽에 ' : '아래에 ') + unit + ' 추가',
      compare && count >= MAX_COMPARISON_ITEMS)}
    {index != null && <>
      {item('previous', tabs ? faArrowLeft : faArrowUp, tabs ? '왼쪽으로 이동' : '위로 이동', index === 0)}
      {item('next', tabs ? faArrowRight : faArrowDown, tabs ? '오른쪽으로 이동' : '아래로 이동', index === count - 1)}
      {compare && block.items[index]?.icon && item('clear-icon', faEraser, '아이콘 지우기')}
    </>}
    {tabs && item('search', faMagnifyingGlass, block.searchable ? '검색 허용 끄기' : '검색 허용 켜기')}
    <div className={styles.rule} role="separator" />
    {item('copy', faCopy, name + ' 전체 복사')}
    {item('paragraph', faParagraph, name + ' 아래에 빈 문단 추가')}
    <div className={styles.rule} role="separator" />
    {!removeBlock && item('remove', faTrashCan, '이 ' + unit + ' 삭제', count === 1)}
    {item('delete', faTrashCan, name + ' 전체 삭제')}
  </div>;
}
