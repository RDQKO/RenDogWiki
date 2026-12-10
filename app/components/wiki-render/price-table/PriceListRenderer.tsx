'use client';

import React from 'react';

import SmartImage from '@/components/common/SmartImage';
import { cdn, withVersion } from '@lib/cdn';

import '../../../wiki/css/document-components/price-list.css';
import { ColoredCompressedText } from './PriceTableRenderer';
import { preparePriceTableItems } from './priceTableViewModel';
import type { PriceTableRawItem } from './types';

/*
 * 읽기 화면 전용 시세 목록.
 * 카드 격자(그림 칸이 대부분을 차지하던 방식) 대신
 * "아이콘 · 이름 · 단계 · 가격"을 한 줄로 두어 위아래로 가격을 바로 비교하게 한다.
 * 단계가 있는 아이템은 단계 탭을 항상 보여주고 누르면 그 단계 가격으로 바뀐다.
 * 편집 화면은 기존 PriceTableRenderer(카드)를 그대로 쓴다.
 */

const STAGE_TITLES: Record<string, string> = {
  거가: '거래 가능',
  거불: '거래 불가',
  봉인: '봉인 상태',
  '1각': '1단계 각성',
  '2각': '2단계 각성',
  '3각': '3단계 각성',
  '4각': '4단계 각성',
  MAX: '최대 각성',
};

function resolveImage(src?: string | null) {
  const raw = String(src ?? '').trim();
  return raw ? withVersion(cdn(raw)) : '';
}

export default function PriceListRenderer({ items }: { items: PriceTableRawItem[] }) {
  const prepared = React.useMemo(() => preparePriceTableItems(items), [items]);
  const [stageByKey, setStageByKey] = React.useState<Record<string, number>>({});
  const columns = prepared.length >= 4 ? 2 : 1;

  return (
    <div
      className="price-list"
      data-wiki-block="price-table-card"
      data-price-table-mode="read"
      data-columns={columns}
    >
      <ul className="price-list__items">
        {prepared.map((item) => {
          const stages = item.stages ?? [];
          const multi = stages.length > 1;
          const stageIndex = Math.min(stageByKey[item.viewKey] ?? 0, Math.max(0, stages.length - 1));
          const text = String(item.prices[stageIndex] ?? '').trim();
          const isRange = text.includes('~');
          const src = resolveImage(item.image);
          const name = item.displayName || '이름 없음';

          return (
            <li className="price-list__row" key={item.viewKey} data-has-stages={multi ? 'true' : undefined}>
              <span className="price-list__icon" aria-hidden>
                {src ? (
                  <SmartImage
                    src={src}
                    alt=""
                    width={44}
                    height={44}
                    loading="lazy"
                    decoding="async"
                    style={{ width: '100%', height: '100%', objectFit: 'contain', imageRendering: 'pixelated' }}
                  />
                ) : (
                  <span className="price-list__initial">{Array.from(name)[0]}</span>
                )}
              </span>

              <span className="price-list__main">
                <span className="price-list__name">{name}</span>
                {multi ? (
                  <span className="price-list__stages" role="radiogroup" aria-label={`${name} 단계`}>
                    {stages.map((stage, index) => (
                      <button
                        key={`${stage}-${index}`}
                        type="button"
                        role="radio"
                        aria-checked={index === stageIndex}
                        title={STAGE_TITLES[stage] ?? stage}
                        data-stage={stage}
                        className={index === stageIndex ? 'is-active' : undefined}
                        onClick={() => setStageByKey((prev) => ({ ...prev, [item.viewKey]: index }))}
                      >
                        {stage}
                      </button>
                    ))}
                  </span>
                ) : null}
              </span>

              <span
                className="price-list__price"
                title={isRange ? `거래 시세 범위: ${text.replace('~', ' ~ ')}` : undefined}
                key={`${item.viewKey}-${stageIndex}`}
              >
                {text ? <ColoredCompressedText value={text} /> : <span className="price-list__empty">시세 없음</span>}
                {isRange ? <span className="price-list__hint">최저 ~ 최고</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
