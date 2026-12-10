'use client';

import React from 'react';

import '@/wiki/css/document-components/weapon-spec.css';
import type { WeaponTypeMeta } from '@/components/wiki-render/weapon/weaponMeta';
import {
  displayLevelLabel,
  getWeaponStatDisplay,
  isMaxLevelLabel,
  normalizeWeaponLevelLabels,
} from '@/components/wiki-render/weapon/weaponViewModel';

/*
 * 읽기 화면 전용 무기 정보 카드.
 * - 왼쪽: 등급 색의 그림 칸(아이템 이미지)
 * - 오른쪽: 등급·이름 → 강화 단계 탭(항상 보임) → 능력치 목록 → 영상 버튼
 * 강화 단계를 바꾸면 능력치 옆에 첫 단계 대비 변화량을 함께 보여준다.
 * 편집 화면은 기존 WeaponCardRenderer를 그대로 쓴다.
 */

type StatLike = {
  key?: string;
  label?: string;
  unit?: string;
  summary?: unknown;
  value?: unknown;
  values?: unknown[];
  levels?: unknown[];
};

type WeaponSpecCardProps = {
  name: string;
  meta: WeaponTypeMeta;
  stats: StatLike[];
  levelLabels: string[];
  spiritLayout: boolean;
  selectedLevelIndex: number | null;
  onLevelChange: (index: number) => void;
  image: React.ReactNode;
  onVideoClick?: () => void;
};

const NUMBER_PART = /[+\-−]?\d[\d,]*(?:\.\d+)?/g;

function parseNumbers(value: string) {
  const matches = value.match(NUMBER_PART);
  if (!matches) return null;
  const numbers = matches.map((part) => Number(part.replace(/,/g, '').replace('−', '-')));
  return numbers.every(Number.isFinite) ? numbers : null;
}

function formatDelta(delta: number) {
  const rounded = Math.round(delta * 100) / 100;
  if (rounded === 0) return '0';
  const text = Math.abs(rounded).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  return `${rounded > 0 ? '+' : '−'}${text}`;
}

/** "80 / 50" vs "50 / 30" → "+30 / +20". 형식이 다르면 표시하지 않는다. */
function describeChange(current: string, base: string) {
  if (!current || !base || current === base) return '';
  const now = parseNumbers(current);
  const before = parseNumbers(base);
  if (!now || !before || now.length !== before.length || now.length > 3) return '';
  const deltas = now.map((value, index) => value - before[index]);
  if (deltas.every((delta) => delta === 0)) return '';
  return deltas.map(formatDelta).join(' / ');
}

export default function WeaponSpecCard({
  name,
  meta,
  stats,
  levelLabels,
  spiritLayout,
  selectedLevelIndex,
  onLevelChange,
  image,
  onVideoClick,
}: WeaponSpecCardProps) {
  const labels = normalizeWeaponLevelLabels(levelLabels, spiritLayout);
  const hasLevels = labels.length > 1;
  const activeIndex = selectedLevelIndex ?? Math.max(0, labels.length - 1);
  const style = {
    '--wsc-c1': meta.headerBg,
    '--wsc-c2': meta.border,
    '--wsc-c3': meta.badgeBg,
  } as React.CSSProperties;

  return (
    <section className="wsc" style={style} aria-label={`${name} 정보`}>
      <div className="wsc-art" aria-hidden={!image}>
        <span className="wsc-art__glow" aria-hidden />
        <div className="wsc-art__image">{image}</div>
      </div>

      <header className="wsc-head">
        <span className="wsc-rarity">{meta.label}</span>
        <h4 className="wsc-name">{name}</h4>
      </header>

      {hasLevels ? (
        <div className="wsc-levels" role="radiogroup" aria-label="강화 단계">
          {labels.map((label, index) => {
            const active = index === activeIndex;
            const max = isMaxLevelLabel(label, label);
            return (
              <button
                key={`${label}-${index}`}
                type="button"
                role="radio"
                aria-checked={active}
                title={label}
                className={[
                  'wsc-level',
                  active ? 'is-active' : '',
                  max ? 'is-max' : '',
                ].filter(Boolean).join(' ')}
                onClick={() => onLevelChange(index)}
              >
                {displayLevelLabel(label)}
              </button>
            );
          })}
        </div>
      ) : null}

      <dl className="wsc-stats" data-count={stats.length}>
        {stats.map((stat, index) => {
          const { value, unit } = getWeaponStatDisplay(stat as never, activeIndex);
          const base = hasLevels && activeIndex > 0
            ? getWeaponStatDisplay(stat as never, 0).value
            : '';
          const change = describeChange(String(value ?? ''), String(base ?? ''));
          return (
            <div className="wsc-stat" key={stat.key ?? `${stat.label}-${index}`}>
              <dt>{String(stat.label ?? '').trim() || '정보'}</dt>
              <dd>
                <span className="wsc-stat__value" key={`${activeIndex}-${value}`}>
                  {value || '-'}
                  {unit ? <span className="wsc-stat__unit">{unit}</span> : null}
                </span>
                {change ? (
                  <span className="wsc-stat__change" title={`${labels[0]} 대비`}>
                    {change}
                  </span>
                ) : null}
              </dd>
            </div>
          );
        })}
      </dl>

      {onVideoClick ? (
        <button type="button" className="wsc-video" onClick={onVideoClick}>
          <svg viewBox="0 0 20 20" aria-hidden focusable="false">
            <path d="M7 5.5v9l7-4.5-7-4.5Z" fill="currentColor" />
          </svg>
          스킬 사용 영상
        </button>
      ) : null}
    </section>
  );
}
