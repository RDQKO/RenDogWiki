'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import ManagedImage from '@/components/common/ManagedImage';
import { toProxyUrl } from '@lib/cdn';
import { readVillageNameFromPage, resolveVillageTheme } from '@/wiki/lib/villageTheme';
import NpcPictureSlider from './NpcPictureSlider';
import '@/wiki/css/document-components/village-modal-theme.css';
import '@/wiki/css/wiki-detail-modal.css';

const details = {
  quest: ['퀘스트 NPC', '퀘스트 정보', '위치와 진행 조건을 확인하세요.', '퀘스트 상세 정보'],
  npc: ['NPC', 'NPC 정보', '위치와 대사를 확인하세요.', 'NPC 상세 정보'],
  head: ['머리찾기', '머리 위치', '사진과 좌표를 함께 확인하세요.', '머리 상세 정보'],
} as const;

type Props = {
  mode: keyof typeof details;
  name: string;
  village: string;
  icon?: string;
  pictures?: string[];
  onClose: () => void;
  children: ReactNode;
};

export function useVillageName(village?: string | null) {
  const [detected, setDetected] = useState('');
  useEffect(() => {
    if (!village) setDetected(readVillageNameFromPage());
  }, [village]);
  return village || detected;
}

export function VillageIcon({ value }: { value?: string }) {
  if (!value) return null;
  return /^https?:\/\//i.test(value.trim())
    ? <ManagedImage src={toProxyUrl(value)} draggable={false} alt="" />
    : <span aria-hidden>{value}</span>;
}

export default function VillageDetailModal({
  mode, name, village, icon, pictures, onClose, children,
}: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [fallback, heading, hint, label] = details[mode];
  const base = mode === 'head' ? 'head-detail-modal' : 'npc-detail-modal';

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    document.body.classList.add('rd-modal-open');
    if (element.showModal) element.showModal();
    else element.setAttribute('open', '');
    return () => {
      element.close?.();
      document.body.classList.remove('rd-modal-open');
    };
  }, []);

  useEffect(() => {
    if (dialog.current?.showModal) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <dialog
      ref={dialog}
      className={`npc-modal-backdrop ${base}-backdrop`}
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onCancel={event => { event.preventDefault(); onClose(); }}
    >
      <div
        className={`npc-modal-main ${base} wiki-village-modal`}
        data-npc-modal-mode={mode === 'head' ? undefined : mode}
        data-village-name={village}
        data-village-theme={resolveVillageTheme(village)}
      >
        <button type="button" className="npc-modal-close-btn" aria-label={`${label} 닫기`} onClick={onClose}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <section className="npc-modal-left" aria-label={`${name} 위치 사진`}>
          <div className="npc-modal-profile">
            <span className="village-avatar" aria-hidden><VillageIcon value={icon || '?'} /></span>
            <div>
              <small>{village || fallback}</small>
              <strong id={titleId}>{name}</strong>
            </div>
          </div>
          <NpcPictureSlider pictures={pictures} name={name} />
        </section>
        <section className="npc-modal-right" aria-label={label}>
          <header className="village-heading">
            <svg viewBox="0 0 24 24" width="23" height="23" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" />
            </svg>
            <div>
              <strong>{heading}</strong>
              <small>{hint}</small>
            </div>
          </header>
          {children}
        </section>
      </div>
    </dialog>
  );
}
