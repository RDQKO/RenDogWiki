// =============================================
// File: app/components/wiki/NpcDetailModal.tsx
// 전체 교체 코드
// =============================================

'use client';
import ManagedImage from '@/components/common/ManagedImage';
import { resolveVillageTheme, readVillageNameFromPage } from '@/wiki/lib/villageTheme';
import '@/wiki/css/document-components/village-modal-theme.css';


import React, {
  useEffect,
  useId,
  useState,
} from 'react';

import {
  toProxyUrl,
} from '@lib/cdn';

import NpcPictureSlider from './NpcPictureSlider';
import QuestDetailModal from './QuestDetailModal';

import '@/wiki/css/wiki-detail-modal.css';
import '@/wiki/css/document-components/quest-detail-modal.css';

type Reward = {
  icon?: string;
  text: string;
};

export type Npc = {
  id: number;
  name: string;
  icon: string;
  pictures?: string[];
  location_x: number;
  location_y: number;
  location_z: number;
  line?: string;
  quest?: string;
  rewards?: Reward[];
  requirement?: string;
  tag?: string | null;
  village_name?: string | null;
};

type Props = {
  npc: Npc;
  onClose: () => void;
  villageName?: string | null;

  /**
   * 퀘스트 상세면 quest,
   * 일반 NPC면 npc.
   */
  mode?: 'quest' | 'npc';
};

function isRemoteImage(
  value?: string | null,
) {
  return (
    typeof value === 'string' &&
    value.startsWith('http')
  );
}

export default function NpcDetailModal({
  npc,
  onClose,
  mode = 'quest',
  villageName,
}: Props) {
  const titleId =
    useId();

  const explicitVillage = npc.village_name || villageName;
  const [detectedVillage, setDetectedVillage] = useState('');
  useEffect(() => { setDetectedVillage(explicitVillage || readVillageNameFromPage()); }, [explicitVillage, npc.id]);
  const resolvedVillage = explicitVillage || detectedVillage;

  const isQuest =
    mode === 'quest';

  useEffect(() => {
    if (isQuest) return;
    document.body.classList.add(
      'rd-modal-open',
    );

    const handleKeyDown = (
      event: KeyboardEvent,
    ) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener(
      'keydown',
      handleKeyDown,
    );

    return () => {
      document.body.classList.remove(
        'rd-modal-open',
      );

      document.removeEventListener(
        'keydown',
        handleKeyDown,
      );
    };
  }, [onClose, isQuest]);

  if (isQuest) {
    return (
      <QuestDetailModal
        key={npc.id}
        npc={npc}
        village={resolvedVillage}
        onClose={onClose}
      />
    );
  }

  return (
    <div
      className={[
        'npc-modal-backdrop',
        'npc-detail-modal-backdrop',
      ].join(' ')}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        className={[
          'npc-modal-main',
          'npc-detail-modal',
          'wiki-village-modal',
        ].join(' ')}
        data-npc-modal-mode={mode}
        data-village-name={resolvedVillage}
        data-village-theme={resolveVillageTheme(resolvedVillage)}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        <section
          className={[
            'npc-modal-left',
            'npc-detail-modal__media',
          ].join(' ')}
          aria-label="NPC 사진"
        >
          <div className="npc-modal-profile">
            <span
              className="npc-detail-modal__profile-icon"
              aria-hidden
            >
              {isRemoteImage(npc.icon) ? (
                <ManagedImage
                  src={toProxyUrl(
                    npc.icon,
                  )}
                  alt=""
                  className="npc-modal-icon"
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                />
              ) : (
                <span className="npc-modal-icon-emoji">
                  {npc.icon || ''}
                </span>
              )}
            </span>

            <span className="npc-detail-modal__profile-copy">
              <span className="npc-detail-modal__eyebrow">
                NPC PROFILE
              </span>

              <strong
                id={titleId}
                className="npc-modal-name"
              >
                {npc.name}
              </strong>
            </span>
          </div>

          <div className="npc-detail-modal__picture-frame">
            <NpcPictureSlider
              pictures={
                npc.pictures || []
              }
            />
          </div>
        </section>

        <section
          className={[
            'npc-modal-right',
            'npc-detail-modal__information',
          ].join(' ')}
          aria-label="NPC 상세 정보"
        >
          <header className="npc-detail-modal__information-heading">
            <span
              className="npc-detail-modal__heading-icon"
              aria-hidden
            >
              <svg
                viewBox="0 0 24 24"
                focusable="false"
              >
                <path
                  d="M7 4.5h10v15H7v-15Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
                <path
                  d="M9.5 8h5M9.5 11.5h5M9.5 15h3.2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </svg>
            </span>

            <span>
              <strong>
                NPC 정보
              </strong>

              <small>
                위치와 대사를 확인하세요.
              </small>
            </span>
          </header>

          <div
            className="mgr-pill-row"
            data-detail-field="location"
          >
            <span className="mgr-pill-label">
              위치
            </span>

            <span className="mgr-pill-value">
              <span className="quest-detail-loc">
                (
                {' '}
                {npc.location_x},
                {' '}
                {npc.location_y},
                {' '}
                {npc.location_z}
                {' '}
                )
              </span>
            </span>
          </div>

          <div
            className={[
              'mgr-pill-row',
              'mgr-pill-row--multi',
            ].join(' ')}
            data-detail-field="dialogue"
          >
            <span className="mgr-pill-label">
              대사
            </span>

            <div className="mgr-pill-value">
              {npc.line?.trim() ? (
                <div className="npc-line-scroll">
                  {npc.line}
                </div>
              ) : (
                <span className="mgr-placeholder">
                  - 대사 없음 -
                </span>
              )}
            </div>
          </div>
        </section>

        <button
          type="button"
          className="npc-modal-close-btn"
          aria-label="NPC 상세 정보 닫기"
          onClick={onClose}
        >
          <svg
            viewBox="0 0 20 20"
            aria-hidden
            focusable="false"
          >
            <path
              d="m6 6 8 8M14 6l-8 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
