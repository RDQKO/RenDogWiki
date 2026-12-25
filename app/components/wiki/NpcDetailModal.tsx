'use client';

import { useSyncExternalStore } from 'react';
import QuestDetailModal from './QuestDetailModal';
import VillageDetailModal, { useVillageName, VillageIcon } from './VillageDetailModal';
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

const mobileQuery = '(max-width: 768px)';

function subscribeToViewport(onChange: () => void) {
  const viewport = window.matchMedia(mobileQuery);
  viewport.addEventListener('change', onChange);
  return () => viewport.removeEventListener('change', onChange);
}

function isMobileViewport() {
  return window.matchMedia(mobileQuery).matches;
}

export default function NpcDetailModal({
  npc,
  onClose,
  mode = 'quest',
  villageName,
}: Props) {
  const village = useVillageName(npc.village_name || villageName);
  const isMobile = useSyncExternalStore(subscribeToViewport, isMobileViewport, () => false);

  if (mode === 'quest' && isMobile) {
    return <QuestDetailModal key={npc.id} npc={npc} village={village} onClose={onClose} />;
  }

  const rewards = Array.isArray(npc.rewards) ? npc.rewards : [];
  return (
    <VillageDetailModal
      key={npc.id}
      mode={mode}
      name={npc.name}
      village={village}
      icon={npc.icon}
      pictures={npc.pictures || []}
      onClose={onClose}
    >
      <div className="village-field" data-detail-field="location">
        <b>위치</b>
        <div className="village-value village-coordinates">
          {[npc.location_x, npc.location_y, npc.location_z].map((value, i) => (
            <span key={i}><b>{'XYZ'[i]}</b> {value ?? '–'}</span>
          ))}
        </div>
      </div>
      {mode === 'quest' && (
        <>
          <div className="village-field" data-detail-field="quest">
            <b>퀘스트</b>
            <div className="village-value">{npc.quest?.trim() || '등록된 목표가 없어요.'}</div>
          </div>
          <div className="village-field" data-detail-field="reward">
            <b>보상</b>
            <div className="village-value">
              {rewards.length ? rewards.map((reward, i) => (
                <div key={i} className="mgr-chip">
                  <VillageIcon value={reward.icon} />
                  <span>{reward.text}</span>
                </div>
              )) : '등록된 보상이 없어요.'}
            </div>
          </div>
          {npc.requirement?.trim() && (
            <div className="village-field" data-detail-field="requirement">
              <b>선행조건</b>
              <div className="village-value">{npc.requirement}</div>
            </div>
          )}
        </>
      )}
      <div className="village-field village-dialogue" data-detail-field="dialogue">
        <b>대사</b>
        <div className="village-value">{npc.line?.trim() || '등록된 대사가 없어요.'}</div>
      </div>
    </VillageDetailModal>
  );
}
