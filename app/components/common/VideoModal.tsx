'use client';

import Modal from './Modal';
import OnDemandVideo from './OnDemandVideo';
import styles from './VideoModal.module.css';

export type VideoModalProps = {
  open: boolean;
  url: string;
  onClose: () => void;
  autoPlay?: boolean;
  controlsList?: string;
};

export default function VideoModal({
  open,
  url,
  onClose,
  autoPlay = false,
  controlsList,
}: VideoModalProps) {
  return (
    <Modal open={open} onClose={onClose} ariaLabel="무기 영상" surfaceClassName={styles.surface}>
      <div
        className={styles.viewer}
        contentEditable={false}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.bar}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="2" y="4" width="20" height="16" rx="4" stroke="currentColor" strokeWidth="1.8" />
            <path d="M10 8.5v7l6-3.5z" fill="currentColor" />
          </svg>
          스킬 사용 영상
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label="영상 닫기"
            title="닫기"
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <OnDemandVideo
          key={url}
          className={styles.video}
          src={url}
          controls
          controlsList={controlsList}
          autoPlay={autoPlay}
          playsInline
          tabIndex={0}
          aria-label="무기 영상"
        />
      </div>
    </Modal>
  );
}
