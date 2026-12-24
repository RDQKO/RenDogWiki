'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { toProxyUrl } from '@lib/cdn';
import { resolveVillageTheme } from '@/wiki/lib/villageTheme';
import ManagedImage from '@/components/common/ManagedImage';
import type { Npc } from './NpcDetailModal';
import styles from './QuestDetailModal.module.css';

type Props = {
  npc: Npc;
  village: string;
  onClose: () => void;
};

function Icon({ value }: { value?: string }) {
  if (!value) return null;
  return /^https?:\/\//i.test(value)
    ? <ManagedImage src={toProxyUrl(value)} draggable={false} alt="" />
    : <span aria-hidden>{value}</span>;
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
      <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function LocationPhotos({ pictures, name }: { pictures: string[]; name: string }) {
  const zoom = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const total = pictures.length;
  if (!total) return <p className={styles.empty}>등록된 위치 사진이 없어요.</p>;

  const move = (by: number) => setIndex(i => (i + by + total) % total);

  return (
    <div className={styles.photos}>
      {pictures.map((picture, i) => (
        <button
          type="button"
          key={i}
          aria-label={`위치 사진 ${i + 1} 확대`}
          className={styles.shot}
          onClick={() => {
            setIndex(i);
            zoom.current?.showModal();
          }}
        >
          <ManagedImage
            src={toProxyUrl(picture)}
            alt={`${name} 위치 ${i + 1}`}
            loading={i === 0 ? 'eager' : 'lazy'}
          />
          <span aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6M10 6.5v7M6.5 10h7" />
            </svg>
          </span>
        </button>
      ))}
      <dialog
        ref={zoom}
        aria-label={`${name} 위치 사진 확대`}
        className={styles.zoom}
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            move(event.key === 'ArrowLeft' ? -1 : 1);
          }
        }}
      >
        <div className={styles.zoomBar}>
          <span aria-live="polite">{index + 1} / {total}</span>
          {total > 1 && <>
            <button type="button" aria-label="이전 사진" onClick={() => move(-1)}>←</button>
            <button type="button" aria-label="다음 사진" onClick={() => move(1)}>→</button>
          </>}
          <button type="button" aria-label="확대 사진 닫기" onClick={() => zoom.current?.close()}>
            <CloseIcon />
          </button>
        </div>
        <ManagedImage src={toProxyUrl(pictures[index])} alt={`${name} 위치 ${index + 1}`} />
      </dialog>
    </div>
  );
}

export default function QuestDetailModal({ npc, village, onClose }: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const rewards = Array.isArray(npc.rewards) ? npc.rewards : [];
  const pictures = Array.isArray(npc.pictures) ? npc.pictures.filter(Boolean) : [];

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    document.body.classList.add('rd-modal-open');
    el.showModal?.();
    return () => {
      el.close?.();
      document.body.classList.remove('rd-modal-open');
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className={`npc-detail-modal wiki-village-modal ${styles.quest}`}
      data-npc-modal-mode="quest"
      data-village-name={village}
      data-village-theme={resolveVillageTheme(village)}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={event => {
        // Escape in the photo viewer should only dismiss the enlarged photo.
        if (event.target === event.currentTarget) {
          event.preventDefault();
          onClose();
        }
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className={styles.identity}>
        {npc.icon && <div className={styles.avatar}><Icon value={npc.icon} /></div>}
        <div>
          <span>{village || '퀘스트 NPC'}</span>
          <h2 id={titleId}>{npc.name}</h2>
        </div>
        <button type="button" aria-label="퀘스트 상세 정보 닫기" onClick={onClose}><CloseIcon /></button>
      </header>
      <section className={styles.content} aria-label="퀘스트 상세 정보" tabIndex={0}>
        <blockquote className={styles.dialogue} data-detail-field="dialogue">
          {npc.line?.trim() || '등록된 대사가 없어요.'}
        </blockquote>
        <div className={styles.goal} data-detail-field="quest">
          <h3>퀘스트 목표</h3>
          <p>{npc.quest?.trim() || '등록된 목표가 없어요.'}</p>
          {npc.requirement?.trim() && (
            <div className={styles.requirement} data-detail-field="requirement">
              <strong>선행 조건</strong> {npc.requirement}
            </div>
          )}
        </div>
        <div className={styles.row} data-detail-field="reward">
          <h3>보상</h3>
          {rewards.length ? (
            <ul className={styles.rewards}>
              {rewards.map((reward, i) => (
                <li key={i}>
                  <Icon value={reward.icon} />
                  <span>{reward.text}</span>
                </li>
              ))}
            </ul>
          ) : <span className={styles.empty}>등록된 보상이 없어요.</span>}
        </div>
        <div className={styles.row} data-detail-field="location">
          <h3>위치</h3>
          <div className={styles.coordinates}>
            {[npc.location_x, npc.location_y, npc.location_z].map((n, i) => (
              <span key={i}><b>{'XYZ'[i]}</b> {n ?? '–'}</span>
            ))}
          </div>
        </div>
        <LocationPhotos pictures={pictures} name={npc.name} />
      </section>
    </dialog>
  );
}
