'use client';

import VillageDetailModal, { useVillageName } from './VillageDetailModal';
import '@/wiki/css/document-components/head-detail-modal.css';

export type HeadLike = {
  id: number;
  order: number;
  location_x: number;
  location_y: number;
  location_z: number;
  pictures?: string[];
};

export type HeadDetailModalProps = {
  head: HeadLike;

  /**
   * 현재 머리찾기 문서의 대표 아이콘.
   * 이미지 URL 또는 이모지를 지원한다.
   */
  docIcon?: string;

  /**
   * 전달하지 않아도 현재 문서 제목에서 자동 감지한다.
   */
  villageName?: string | null;

  onClose: () => void;
};

export default function HeadDetailModal({ head, docIcon, villageName, onClose }: HeadDetailModalProps) {
  const village = useVillageName(villageName);
  const coords = [head.location_x, head.location_y, head.location_z];
  return (
    <VillageDetailModal
      key={head.id}
      mode="head"
      village={village}
      icon={docIcon}
      name={`${head.order}번 머리`}
      pictures={head.pictures || []}
      onClose={onClose}
    >
      <div className="village-field">
        <b>좌표</b>
        <div className="village-value">{coords.join(', ')}</div>
      </div>
      <div className="head-detail-modal__axis-grid">
        {coords.map((value, i) => <span key={i}><b>{'XYZ'[i]}</b>{value}</span>)}
      </div>
      <div className="head-detail-modal__guide">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M9 9a3 3 0 1 1 4.2 2.7Q12 12.3 12 14m0 3h.01" />
        </svg>
        사진 속 주변 지형을 기준으로 좌표의 정확한 위치를 찾을 수 있습니다.
      </div>
    </VillageDetailModal>
  );
}
