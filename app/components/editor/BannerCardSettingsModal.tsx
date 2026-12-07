'use client';

import React, { useEffect, useId, useState } from 'react';
import { ModalCard } from '@/components/common/Modal';
import ImageSelectModal from '@/components/image/ImageSelectModal';
import type { BannerCardData, BannerCardRowElement } from '@/types/slate';
import BannerCardRow from '@/components/wiki-render/banner/BannerCardRow';
import { DEFAULT_BANNER_COLOR, emptyBannerCard, normalizeBannerRow, safeBannerUrl } from '@/components/wiki-render/banner/bannerCardModel';
import styles from './BannerCardSettingsModal.module.css';

const PRESETS = ['#86b85b', '#56a2b8', '#7888ce', '#b483c4', '#cd8794', '#cca654'];
export default function BannerCardSettingsModal({ open, initial, editing = false, onClose, onSave }: {
  open: boolean; initial?: BannerCardRowElement; editing?: boolean; onClose: () => void; onSave: (value: BannerCardRowElement) => void;
}) {
  const id = useId();
  const [columns, setColumns] = useState<1 | 2>(1);
  const [cards, setCards] = useState<BannerCardData[]>([emptyBannerCard(), emptyBannerCard()]);
  const [accentColor, setAccentColor] = useState(DEFAULT_BANNER_COLOR);
  const [active, setActive] = useState(0);
  const [error, setError] = useState('');
  const [picker, setPicker] = useState<{ index: number; field: 'iconUrl' | 'bannerUrl' } | null>(null);
  useEffect(() => {
    if (!open) return;
    const row = normalizeBannerRow(initial);
    setColumns(row.columns); setCards([row.cards[0], row.cards[1] ?? emptyBannerCard()]);
    setAccentColor(row.accentColor); setActive(0); setError(''); setPicker(null);
    // Opening from the toolbar must close its dropdowns without losing the saved Slate range.
    window.dispatchEvent(new CustomEvent('editor:close-dropdowns'));
    // The initial value is a snapshot for this opening, not a live reset of in-progress fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const patch = (index: number, value: Partial<BannerCardData>) => setCards(previous => previous.map((card, i) => i === index ? { ...card, ...value } : card));
  const card = cards[active];
  const color = columns === 1 ? accentColor : card.accentColor ?? DEFAULT_BANNER_COLOR;
  const setColor = (value: string) => columns === 1 ? setAccentColor(value) : patch(active, { accentColor: value });
  const save = () => {
    for (let i = 0; i < columns; i++) {
      const c = cards[i];
      const invalid = !c.title.trim() ? '제목을 입력하세요.' : !safeBannerUrl(c.url) ? '연결할 문서 주소 또는 http(s) 링크를 입력하세요.'
        : c.iconUrl.trim() && !safeBannerUrl(c.iconUrl, true) ? '아이콘 이미지 주소를 확인하세요.'
        : c.bannerUrl.trim() && !safeBannerUrl(c.bannerUrl, true) ? '배너 이미지 주소를 확인하세요.'
        : columns === 2 && c.accentColor !== undefined && !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(c.accentColor) ? '강조색은 #으로 시작하는 색상 코드로 입력하세요.' : '';
      if (invalid) { setActive(i); setError(`${i + 1}번 카드: ${invalid}`); return; }
    }
    if (!/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(accentColor)) { setError('강조색은 #으로 시작하는 색상 코드로 입력하세요.'); return; }
    onSave(normalizeBannerRow({ columns, cards, accentColor }));
  };
  return <>
    <ModalCard open={open} title={editing ? '배너 링크 카드 설정' : '배너 링크 카드 추가'} width={1080} onClose={onClose}
      actions={<><button type="button" className="rd-btn secondary" onClick={onClose}>취소</button><button type="submit" form={id} className="rd-btn primary">{editing ? '적용' : '삽입'}</button></>}>
      <form id={id} className={styles.form} onSubmit={event => { event.preventDefault(); save(); }}>
        <fieldset className={styles.layout}><legend>한 줄에 배치할 카드</legend>
          {([1, 2] as const).map(value => <label key={value} className={styles.choice} data-selected={columns === value}>
            <input type="radio" name={`${id}-columns`} checked={columns === value} onChange={() => { setColumns(value); setActive(0); setError(''); }} />
            <span><strong>{value === 1 ? '1칸 · 강조형' : '2칸 · 나란히'}</strong><small>{value === 1 ? '전체 폭에 강조색과 안내 문구를 표시합니다.' : '서로 다른 카드 두 개를 같은 줄에 표시합니다.'}</small></span>
          </label>)}
        </fieldset>
        {columns === 2 && <div className={styles.tabs} role="group" aria-label="편집할 카드">
          {[0, 1].map(index => <button type="button" key={index} aria-pressed={active === index} onClick={() => { setActive(index); setError(''); }}>{index + 1}번 카드</button>)}
        </div>}
        <div className={styles.fields}>
          <label className={styles.field}>제목<input className="rd-input" value={card.title} maxLength={120} onChange={e => patch(active, { title: e.target.value })} placeholder="예: 가이드" /></label>
          <label className={styles.field}>부제목<input className="rd-input" value={card.subtitle} maxLength={240} onChange={e => patch(active, { subtitle: e.target.value })} placeholder="예: 길라잡이 · 뉴비 가이드" /></label>
          <label className={`${styles.field} ${styles.wide}`}>연결할 문서 또는 링크<input className="rd-input" value={card.url} onChange={e => patch(active, { url: e.target.value })} placeholder="문서 주소를 붙여넣으세요. 예: /wiki?id=355" /></label>
          {(['iconUrl', 'bannerUrl'] as const).map(field => <div className={`${styles.field} ${styles.wide}`} key={field}>
            <label htmlFor={`${id}-${field}`}>{field === 'iconUrl' ? '아이콘 이미지' : '배너 이미지'}</label>
            <div className={styles.mediaInput}><input id={`${id}-${field}`} className="rd-input" value={card[field]} placeholder="이미지 주소를 입력하거나 선택하세요" onChange={e => patch(active, { [field]: e.target.value })} />
              <div className={styles.mediaActions}><button type="button" className="rd-btn secondary" onClick={() => setPicker({ index: active, field })}>이미지 선택</button>
                {card[field] && <button type="button" className="rd-btn secondary" onClick={() => patch(active, { [field]: '' })} aria-label={field === 'iconUrl' ? '아이콘 지우기' : '배너 지우기'}>지우기</button>}</div>
            </div>
          </div>)}
          {columns === 1 && <label className={styles.field}>강조 문구 <span className={styles.help}>(선택)</span><input className="rd-input" value={card.badge} maxLength={100} placeholder="예: 처음이라면 여기부터!" onChange={e => patch(active, { badge: e.target.value })} /></label>}
          <div className={styles.field}><span>강조색</span>
            {columns === 2 && <label className={styles.accentToggle}><input type="checkbox" checked={card.accentColor !== undefined} onChange={e => patch(active, { accentColor: e.target.checked ? DEFAULT_BANNER_COLOR : undefined })} />이 카드에 강조색 사용</label>}
            {(columns === 1 || card.accentColor !== undefined) && <><div className={styles.colorInput}>
              <input aria-label="강조색 선택" type="color" value={/^#[\da-f]{6}$/i.test(color) ? color : DEFAULT_BANNER_COLOR} onChange={e => setColor(e.target.value)} />
              <input id={`${id}-color`} aria-label="강조색 코드" className="rd-input" value={color} maxLength={7} onChange={e => setColor(e.target.value)} />
            </div><div className={styles.presets}>{PRESETS.map(preset => <button type="button" key={preset} style={{ backgroundColor: preset }} aria-label={`강조색 ${preset}`} aria-pressed={color.toLowerCase() === preset} onClick={() => setColor(preset)} />)}</div></>}
          </div>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.preview}><span className={styles.previewLabel}>문서에 표시될 모습</span><BannerCardRow value={{ columns, cards, accentColor }} clickable={false} /></div>
      </form>
    </ModalCard>
    <ImageSelectModal open={open && !!picker} onClose={() => setPicker(null)} onSelectImage={(url, _name, row) => {
      if (!picker) return;
      if (row?.mime_type?.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg)(?:[?#]|$)/i.test(url)) { setError('배너와 아이콘에는 이미지를 선택해주세요.'); setPicker(null); return; }
      patch(picker.index, { [picker.field]: url }); setError(''); setPicker(null);
    }} />
  </>;
}
