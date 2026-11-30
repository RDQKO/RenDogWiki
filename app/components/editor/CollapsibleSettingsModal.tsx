'use client';

import React, { useEffect, useId, useState } from 'react';
import { ModalCard } from '@/components/common/Modal';
import CollapsibleBlock from '@/components/wiki-render/collapsible/CollapsibleBlock';
import { DEFAULT_COLLAPSIBLE, type CollapsibleOptions } from './helpers/collapsible';
import styles from './CollapsibleSettingsModal.module.css';

export default function CollapsibleSettingsModal({ open, initial = DEFAULT_COLLAPSIBLE, onClose, onSave }: {
  open: boolean; initial?: CollapsibleOptions; onClose: () => void; onSave: (value: CollapsibleOptions) => void;
}) {
  const id = useId();
  const [title, setTitle] = useState(initial.title);
  const [defaultOpen, setDefaultOpen] = useState(initial.defaultOpen !== false);
  useEffect(() => {
    if (open) { setTitle(initial.title); setDefaultOpen(initial.defaultOpen !== false); }
  }, [open, initial.title, initial.defaultOpen]);
  const save = () => onSave({ title: title.trim() || DEFAULT_COLLAPSIBLE.title, defaultOpen });
  return <ModalCard open={open} title="접기·펼치기 설정" width={520} onClose={onClose}
    actions={<><button type="button" className="rd-btn secondary" onClick={onClose}>취소</button><button type="submit" form={id} className="rd-btn primary">확인</button></>}>
    <form id={id} className={styles.form} onSubmit={event => { event.preventDefault(); save(); }}>
      <p className={styles.description}>긴 설명이나 추가 정보를 한 영역으로 묶어 보여줄 수 있습니다.</p>
      <div className={styles.field}>
        <label className={styles.fieldLabel} htmlFor={`${id}-title`}>영역 제목</label>
        <input id={`${id}-title`} className="rd-input" value={title} maxLength={200}
          placeholder="예: 입장 전에 확인해 주세요" onChange={event => setTitle(event.target.value)} />
      </div>
      <fieldset className={styles.choices}>
        <legend className={styles.legend}>문서를 처음 열었을 때</legend>
        <div className={styles.options}>
          {[true, false].map(value => <label key={String(value)} className={styles.option} data-selected={defaultOpen === value}>
            <input type="radio" name={`${id}-initial-state`} value={value ? 'open' : 'closed'} checked={defaultOpen === value}
              onChange={() => setDefaultOpen(value)} />
            <span className={styles.optionText}>
              <span className={styles.optionTitle}>{value ? '펼쳐서 표시' : '접어서 표시'}</span>
              <span className={styles.optionDescription}>{value ? '제목과 내용을 함께 보여줍니다.' : '제목을 누르면 내용이 나타납니다.'}</span>
            </span>
          </label>)}
        </div>
      </fieldset>
      <div className={styles.preview}>
        <div className={styles.previewHeading}><strong>문서 미리보기</strong><span>제목을 눌러 확인해 보세요</span></div>
        <CollapsibleBlock title={title} defaultOpen={defaultOpen}>
          <p className={styles.previewText}>선택한 본문이 이곳에 표시됩니다.</p>
        </CollapsibleBlock>
      </div>
      <p className={styles.help}>독자는 언제든 제목을 눌러 상태를 바꿀 수 있습니다.</p>
    </form>
  </ModalCard>;
}
