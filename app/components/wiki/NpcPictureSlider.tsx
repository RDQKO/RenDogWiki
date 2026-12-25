'use client';

import { useState } from 'react';
import { toProxyUrl } from '@lib/cdn';
import ManagedImage from '@/components/common/ManagedImage';

export default function NpcPictureSlider({ pictures = [], name }: { pictures?: string[]; name: string }) {
  const [index, setIndex] = useState(0);
  const total = pictures.length;
  if (!total) return <div className="npc-picture-slider-empty">사진 없음</div>;

  const current = index < total ? index : 0;
  const move = (by: number) => setIndex((current + by + total) % total);
  return (
    <div
      className="npc-picture-slider"
      role="group"
      aria-label={`${name} 위치 사진`}
      onKeyDown={event => {
        if (total <= 1) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <ManagedImage
        src={toProxyUrl(pictures[current])}
        alt={`${name} 위치 ${current + 1}`}
        className="npc-picture-img"
        decoding="async"
        draggable={false}
      />
      {total > 1 && (
        <div className="village-slide-controls">
          <button type="button" onClick={() => move(-1)} aria-label="이전 사진">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m15 6-6 6 6 6" />
            </svg>
          </button>
          <span aria-live="polite">{current + 1} / {total}</span>
          <button type="button" onClick={() => move(1)} aria-label="다음 사진">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
