'use client';

import React from 'react';
import ManagedImage from '@/components/common/ManagedImage';
import { cdn } from '@lib/cdn';
import type { BannerCardData, BannerCardRowElement } from '@/types/slate';
import useWikiDocumentHref from '../link/useWikiDocumentHref';
import { isInternalWikiHref } from '../link/linkUtils';
import { bannerPalette, normalizeBannerRow } from './bannerCardModel';
import styles from './bannerCard.module.css';

function accentVariables(accentColor: string): React.CSSProperties {
  const variables: Record<string, string> = {};
  for (const [name, dark] of [['light', false], ['dark', true]] as const) {
    for (const [key, color] of Object.entries(bannerPalette(accentColor, dark))) variables[`--banner-${name}-${key}`] = color;
  }
  return variables as React.CSSProperties;
}

function BannerCard({ card, featured, clickable, onWikiNavigate }: {
  card: BannerCardData; featured: boolean; clickable: boolean; onWikiNavigate?: (href: string) => void;
}) {
  const href = useWikiDocumentHref(card.url);
  const content = <>
    {card.bannerUrl && <div className={styles.art} aria-hidden="true"><ManagedImage src={cdn(card.bannerUrl)} alt="" loading="lazy" decoding="async" draggable={false} /></div>}
    <div className={styles.headline}>
      {card.iconUrl && <ManagedImage className={styles.icon} src={cdn(card.iconUrl)} alt="" loading="lazy" decoding="async" draggable={false} />}
      <div className={styles.copy}>
        {featured && card.badge && <span className={styles.badge}>{card.badge}</span>}
        <span className={styles.title}>{card.title || '카드 제목'}</span>
        {card.subtitle && <span className={styles.subtitle}>{card.subtitle}</span>}
      </div>
    </div>
  </>;
  const className = [styles.card, (featured || card.accentColor) && styles.accented, featured && styles.featured].filter(Boolean).join(' ');
  const colorStyle = !featured && card.accentColor ? accentVariables(card.accentColor) : undefined;
  if (!clickable || !href) return <div className={className} style={colorStyle}>{content}</div>;
  return <a className={className} style={colorStyle} href={href} onClick={event => {
    if (!onWikiNavigate || !isInternalWikiHref(href) || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault(); event.stopPropagation(); onWikiNavigate(href);
  }}>{content}</a>;
}

export default function BannerCardRow({ value, clickable = true, onWikiNavigate }: {
  value: Partial<BannerCardRowElement>; clickable?: boolean; onWikiNavigate?: (href: string) => void;
}) {
  const row = normalizeBannerRow(value);
  return <div className={styles.shell} data-banner-card-row data-columns={row.columns} style={accentVariables(row.accentColor)}>
    <div className={styles.grid}>
      {row.cards.map((card, index) => <BannerCard key={index} card={card} featured={row.columns === 1} clickable={clickable} onWikiNavigate={onWikiNavigate} />)}
    </div>
  </div>;
}
