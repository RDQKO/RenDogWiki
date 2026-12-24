'use client';

import { useEffect, useRef, useState } from 'react';
import { ModalCard } from './Modal';
import { useImageStyle } from '@/components/image/ImageReplacementProvider';
import { IMAGE_STYLES, IMAGE_STYLE_LABELS, IMAGE_STYLE_SWITCHING_ENABLED } from '@lib/imageReplacements';
import styles from './ImageStyleSelector.module.css';

export default function ImageStyleSelector() {
  const { style, setStyle, samples } = useImageStyle();
  const [preparing, setPreparing] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  const cube = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
    <path d="m12 2 9 5v10l-9 5-9-5V7l9-5Z" /><path d="m3 7 9 5 9-5M12 12v10" />
  </svg>;
  const options = IMAGE_STYLES.map(value => <button key={value} type="button" aria-label={`${IMAGE_STYLE_LABELS[value]} 이미지`}
      aria-pressed={style === value} aria-haspopup={IMAGE_STYLE_SWITCHING_ENABLED ? undefined : 'dialog'}
      title={IMAGE_STYLE_SWITCHING_ENABLED ? `${IMAGE_STYLE_LABELS[value]} 이미지로 보기 (미할당 시 2D)` : '이미지 모드 전환 준비중'}
      onClick={event => {
        if (!IMAGE_STYLE_SWITCHING_ENABLED) { setPreparing(true); return; }
        setStyle(value);
        const menu = event.currentTarget.closest('details');
        if (menu) menu.open = false;
        menu?.querySelector('summary')?.focus();
      }}>
      <span aria-hidden="true" className={styles.thumbnail}
        style={samples?.[value] ? { backgroundImage: `url("${encodeURI(samples[value])}")` } : undefined} />
      {IMAGE_STYLE_LABELS[value]}{style === value && <span aria-hidden="true">✓</span>}
    </button>);
  return <><div className={styles.selector}>
    <details ref={menu} onBlur={e => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
    }} onKeyDown={e => {
      if (e.key === 'Escape') {
        e.currentTarget.open = false;
        e.currentTarget.querySelector('summary')?.focus();
      }
    }}>
      <summary aria-label={`이미지 종류 선택: ${IMAGE_STYLE_LABELS[style]}`} title="이미지 종류 선택">
        {cube}<span>{IMAGE_STYLE_LABELS[style]}</span>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
      </summary>
      <div className={styles.menu} role="group" aria-label="이미지 종류">{options}</div>
    </details>
  </div>
    <ModalCard open={preparing} onClose={() => setPreparing(false)} title="준비중" width={360}
      actions={<button type="button" className="rd-btn primary" onClick={() => setPreparing(false)}>확인</button>}>
      <p>이미지 모드 전환 기능은 준비중입니다.</p>
    </ModalCard>
  </>;
}
