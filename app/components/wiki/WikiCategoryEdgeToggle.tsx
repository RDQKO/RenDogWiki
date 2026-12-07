'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import styles from './WikiCategoryEdgeToggle.module.css';

export default function WikiCategoryEdgeToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return <button type="button" className={`${styles.toggle} ${open ? styles.open : ''}`}
    onClick={onToggle} aria-label={open ? '카테고리 닫기' : '카테고리 열기'} aria-expanded={open}
    aria-controls="wiki-category-drawer" aria-haspopup="dialog" title={open ? '카테고리 접기' : '카테고리 펼치기'}>
    <FontAwesomeIcon icon={open ? faChevronLeft : faChevronRight} />
  </button>;
}
