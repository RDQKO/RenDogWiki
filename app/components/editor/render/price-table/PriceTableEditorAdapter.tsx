'use client';

import React, { useEffect, useState } from 'react';
import { ReactEditor, useSlateStatic, type RenderElementProps } from 'slate-react';
import { Editor, Transforms } from 'slate';
import { HistoryEditor } from 'slate-history';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowDown, faArrowUp, faCoins, faEllipsis, faEye, faImage, faPen,
  faPlus, faRotate, faTrashCan,
} from '@fortawesome/free-solid-svg-icons';
import { ModalCard } from '@/components/common/Modal';
import ImageSelectModal from '@/components/image/ImageSelectModal';
import PriceTableReadAdapter from '@lib/read/PriceTableReadAdapter';
import { useLivePriceTableItems } from '@/components/wiki-render/price-table/useLivePriceTableItems';
import type { PriceTableCardElement } from '@/types/slate';
import { controlKeyDown } from '../../GuideControls';
import { changePriceTable, removePriceTable } from '../../helpers/priceTable';
import PriceItemSelectModal from '../../PriceItemSelectModal';
import { usePriceTableBlockGuard } from './usePriceTableBlockGuard';
import styles from './priceEditor.module.css';

type Picker = { kind: 'menu' | 'replace' | 'image'; index: number } | { kind: 'append' };

export default function PriceTableEditorAdapter({ attributes, children, element }: {
  attributes: RenderElementProps['attributes'];
  children: React.ReactNode;
  element: PriceTableCardElement;
}) {
  const editor = useSlateStatic();
  usePriceTableBlockGuard(editor);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [preview, setPreview] = useState(false);
  const close = () => setPicker(null);
  const path = () => ReactEditor.findPath(editor, element);
  const items = useLivePriceTableItems(element.items);

  // Keep live updates out of undo history. A stale fetch must not restore
  // a row that the author has just changed, moved or removed.
  useEffect(() => {
    if (JSON.stringify(items) === JSON.stringify(element.items)) return;
    const at = ReactEditor.findPath(editor, element);
    if (!Editor.hasPath(editor, at) || Editor.node(editor, at)[0] !== element) return;
    const sync = () => Transforms.setNodes(editor, { items }, { at, voids: true });
    if (HistoryEditor.isHistoryEditor(editor)) HistoryEditor.withoutSaving(editor, sync);
    else sync();
  }, [editor, element, items]);

  const edit = (action: Parameters<typeof changePriceTable>[2]) => {
    changePriceTable(editor, path(), action);
    close();
    if (action.type === 'remove') ReactEditor.focus(editor);
  };
  const onContextMenu = (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).closest('input, [role=dialog]')) return;
    event.preventDefault();
    event.stopPropagation();
    window.dispatchEvent(new CustomEvent('editor:price-table-menu', {
      detail: { x: event.clientX, y: event.clientY, path: path() },
    }));
  };
  const onMouseDown = (event: React.MouseEvent) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, input, a, [role=dialog]')) return;
    event.preventDefault();
    event.stopPropagation();
    Transforms.select(editor, Editor.start(editor, path()));
    ReactEditor.focus(editor);
  };
  const row = picker?.kind === 'menu' ? picker.index : -1;
  const move = (type: 'up' | 'down') => {
    changePriceTable(editor, path(), { type, index: row });
    setPicker({ kind: 'menu', index: row + (type === 'up' ? -1 : 1) });
  };

  return <div {...attributes} className="wiki-price-table-edit">
    <div contentEditable={false} className={styles.block} onKeyDown={e => controlKeyDown(editor, e)}
      onContextMenu={onContextMenu} onMouseDown={onMouseDown}>
      <div className="rd-controls" role="group" aria-label="시세표 편집">
        <strong><FontAwesomeIcon icon={faCoins}/>시세표</strong>
        <span className={styles.total} aria-live="polite">{items.length}개</span>
        {!preview && <button type="button" className="rd-add" onClick={() => setPicker({ kind: 'append' })}>
          <FontAwesomeIcon icon={faPlus}/>아이템 추가
        </button>}
        <button type="button" className="rd-append" aria-pressed={preview} onClick={() => setPreview(!preview)}>
          <FontAwesomeIcon icon={preview ? faPen : faEye}/>{preview ? '편집으로 돌아가기' : '미리보기'}
        </button>
        {!preview && <button type="button" className="rd-delete" aria-label="시세표 삭제" onClick={() => {
          if (!window.confirm('시세표 전체를 삭제할까요?')) return;
          removePriceTable(editor, path());
          ReactEditor.focus(editor);
        }}><FontAwesomeIcon icon={faTrashCan}/>삭제</button>}
      </div>
      <PriceTableReadAdapter node={{ items }} renderItem={preview ? undefined : (item, index, image) => {
        const name = item.name || '아이템 선택';
        return <>
          <button className={styles.image} type="button" onClick={() => setPicker({ kind: 'image', index })}
            aria-label={name + ' 이미지 선택'} title="이미지 선택">{image || <FontAwesomeIcon icon={faImage}/>}</button>
          <button className={styles.name} type="button" onClick={() => setPicker({ kind: 'replace', index })}
            aria-label={name + ' 아이템 변경'} title="아이템 변경">{name}</button>
          <button className={styles.menu} type="button" aria-haspopup="dialog" title="행 편집"
            aria-label={name + ' 행 편집'} onClick={() => setPicker({ kind: 'menu', index })}>
            <FontAwesomeIcon icon={faEllipsis}/>
          </button>
        </>;
      }}/>
    </div>
    <div contentEditable={false} onMouseDown={e => e.stopPropagation()} onKeyDown={e => {
      if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation();
    }}>
      {items[row] && <ModalCard title="시세표 행 편집" open width={420} onClose={close}
        actions={<button type="button" className="rd-btn primary" onClick={close}>완료</button>}>
        <div className={styles.options}>
          <div className={styles.rowTitle}>
            <strong>{items[row].name || '아이템 선택'}</strong>
            <span aria-live="polite">{row + 1} / {items.length}</span>
          </div>
          <button type="button" disabled={!row} onClick={() => move('up')}><FontAwesomeIcon icon={faArrowUp}/>위로 이동</button>
          <button type="button" disabled={row === items.length - 1} onClick={() => move('down')}><FontAwesomeIcon icon={faArrowDown}/>아래로 이동</button>
          <button type="button" onClick={() => setPicker({ kind: 'replace', index: row })}><FontAwesomeIcon icon={faRotate}/>아이템 변경</button>
          <button type="button" onClick={() => setPicker({ kind: 'image', index: row })}><FontAwesomeIcon icon={faImage}/>이미지 선택</button>
          {items[row].image && <button type="button" onClick={() => edit({ type: 'image', index: row, image: '' })}>
            <FontAwesomeIcon icon={faTrashCan}/>이미지 제거
          </button>}
          <button type="button" className={styles.danger} disabled={items.length <= 1}
            title={items.length <= 1 ? '마지막 행은 시세표 전체 삭제를 이용하세요.' : '이 행만 삭제'}
            onClick={() => edit({ type: 'remove', index: row })}><FontAwesomeIcon icon={faTrashCan}/>행 삭제</button>
        </div>
      </ModalCard>}
      {picker?.kind === 'image' && <ImageSelectModal open onClose={close}
        onSelectImage={image => edit({ type: 'image', index: picker.index, image })}/>}
      {(picker?.kind === 'append' || picker?.kind === 'replace') &&
        <PriceItemSelectModal mode={picker.kind} onClose={close} onSelect={picked => {
          if (picker.kind === 'append') edit({ type: 'append', items: picked });
          else edit({ type: 'replace', index: picker.index, item: picked[0] });
        }}/>}
    </div>
    {children}
  </div>;
}
