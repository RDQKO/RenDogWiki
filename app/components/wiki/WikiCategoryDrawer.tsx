'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import Modal from '@/components/common/Modal';
import styles from './WikiCategoryDrawer.module.css';

export default function WikiCategoryDrawer({ open, onClose, onCollapse, children }: {
  open: boolean;
  onClose: () => void;
  onCollapse: () => void;
  children: ReactNode;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1440px)');
    const closeOnDesktop = () => { if (desktop.matches) closeRef.current(); };
    closeOnDesktop();
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  return <Modal open={open} onClose={onClose} ariaLabel="카테고리"
    overlayClassName={styles.overlay} surfaceClassName={styles.panel}>
    <div id="wiki-category-drawer" className={styles.content}>
      <div className={styles.heading}>
        <h2>카테고리</h2>
        <button type="button" className={styles.collapse} onClick={onCollapse}>모두 접기</button>
        <button type="button" className={styles.close} onClick={onClose} aria-label="카테고리 닫기">×</button>
      </div>
      <div className={styles.tree}>{children}</div>
    </div>
  </Modal>;
}
