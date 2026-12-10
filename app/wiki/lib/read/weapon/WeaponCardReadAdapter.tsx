'use client';

import React, {
  useMemo,
  useState,
} from 'react';

import SmartImage from '@/components/common/SmartImage';
import {
  WikiBlockFrame,
} from '@/components/wiki-render';
import { isSpiritWeapon } from '@/components/wiki-render/weapon/weaponViewModel';
import WeaponSpecCard from './WeaponSpecCard';
import {
  WEAPON_TYPES_META,
} from '@/components/wiki-render/weapon/weaponMeta';
import {
  resolveWeaponNode,
} from '@/components/wiki-render/weapon/weaponNodeUtils';
import {
  getWeaponLevelLabelsFromStats,
  useWeaponLevelSelection,
} from '@/components/wiki-render/weapon/weaponLevelSelection';

import {
  cdn,
  withVersion,
} from '@lib/cdn';

import VideoModal from '@/components/common/VideoModal';

type WeaponCardReadAdapterProps = {
  node: any;
  keyProp?: React.Key;
  isDarkMode?: boolean;
  isMobile?: boolean;
};

export default function WeaponCardReadAdapter({
  node,
  keyProp,
}: WeaponCardReadAdapterProps) {
  const stats: any[] =
    Array.isArray(
      node.stats,
    )
      ? node.stats
      : [];

  const enabledStats =
    stats.filter(
      (stat) =>
        stat &&
        stat.enabled,
    );

  const levelLabels =
    useMemo(
      () =>
        getWeaponLevelLabelsFromStats(
          enabledStats,
        ),
      [enabledStats],
    );

  const {
    selectedLevelIndex,
    setSelectedLevelIndex,
  } = useWeaponLevelSelection(
    levelLabels,
  );

  const [
    showVideo,
    setShowVideo,
  ] = useState(false);

  const resolvedWeapon =
    resolveWeaponNode(node);

  const {
    weaponType,
    rawImage,
    rawVideo,
    imageVersion,
    videoVersion,
    supportsVideo,
  } = resolvedWeapon;

  const meta =
    WEAPON_TYPES_META[
      weaponType
    ] ??
    WEAPON_TYPES_META.epic;

  const name =
    resolvedWeapon.rawName ||
    '무기 이름 없음';

  const imageSrc =
    rawImage
      ? withVersion(
          cdn(rawImage),
          imageVersion,
        )
      : '';

  const videoSrc =
    rawVideo
      ? withVersion(
          cdn(rawVideo),
          videoVersion,
        )
      : '';

  const content = (
    <>
      <WeaponSpecCard
        name={name}
        meta={meta}
        stats={enabledStats}
        levelLabels={levelLabels}
        spiritLayout={isSpiritWeapon(weaponType)}
        selectedLevelIndex={selectedLevelIndex}
        onLevelChange={setSelectedLevelIndex}
        onVideoClick={
          supportsVideo && videoSrc
            ? () => setShowVideo(true)
            : undefined
        }
        image={
          imageSrc ? (
            <SmartImage
              src={imageSrc}
              alt={name}
              width={160}
              height={160}
              sizes="(max-width: 768px) 96px, 160px"
              loading="lazy"
              decoding="async"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                background: 'transparent',
                imageRendering: 'pixelated',
              }}
            />
          ) : null
        }
      />

      {supportsVideo &&
      videoSrc ? (
        <VideoModal
          open={showVideo}
          url={videoSrc}
          autoPlay
          onClose={() =>
            setShowVideo(
              false,
            )
          }
        />
      ) : null}
    </>
  );

  return (
    <WikiBlockFrame
      key={keyProp}
      mode="read"
      editClassName=
        "wiki-weapon-card-edit"
      readClassName=
        "wiki-weapon-card-read"
      content={content}
    />
  );
}
