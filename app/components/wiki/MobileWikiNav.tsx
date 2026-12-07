'use client';

import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faAlignLeft, faArrowUp, faArrowDown } from '@fortawesome/free-solid-svg-icons';
import Modal from '@/components/common/Modal';
import TableOfContents from './TableOfContents';
import styles from './MobileWikiNav.module.css';

type Heading = { id: string; text: string; icon?: string; level: 1 | 2 | 3 };
type MobileWikiNavProps = {
  headings: Heading[];
  docTitle?: string | null;
  docIcon?: string | null;
  scrollRootSelector?: string;
  headerOffset?: number;
};

export default function MobileWikiNav({ headings, docTitle, docIcon, scrollRootSelector, headerOffset = 72 }: MobileWikiNavProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 1199px)');
    const sync = () => { setCompact(query.matches); if (!query.matches) setIsOpen(false); };
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  useEffect(() => { setIsOpen(false); }, [docTitle]);

  function scroll(toBottom: boolean) {
    const root = document.querySelector<HTMLElement>(scrollRootSelector || '#wiki-scroll-root');
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (root) root.scrollTo({ top: toBottom ? root.scrollHeight : 0, behavior });
    else window.scrollTo({ top: toBottom ? document.documentElement.scrollHeight : 0, behavior });
  }

  if (!compact) return null;
  return <>
    <div className={styles.rail}>
      <button type="button" className={styles.button} aria-label={isOpen ? '목차 닫기' : '목차 열기'}
        aria-expanded={isOpen} aria-controls="wiki-compact-toc" aria-haspopup="dialog" onClick={() => setIsOpen(value => !value)}>
        <FontAwesomeIcon icon={faAlignLeft} />
      </button>
      <div className={styles.stack} role="group" aria-label="문서 탐색">
        <button type="button" className={styles.button} aria-label="상단으로 이동" onClick={() => scroll(false)}><FontAwesomeIcon icon={faArrowUp} /></button>
        <button type="button" className={styles.button} aria-label="하단으로 이동" onClick={() => scroll(true)}><FontAwesomeIcon icon={faArrowDown} /></button>
      </div>
    </div>
    <Modal open={isOpen} onClose={() => setIsOpen(false)} ariaLabel="목차" overlayClassName={styles.overlay} surfaceClassName={styles.panel}>
      <div id="wiki-compact-toc">
        <div className={styles.heading}><h2>문서 목차</h2><button type="button" onClick={() => setIsOpen(false)} aria-label="목차 닫기">×</button></div>
        <div className="wiki-toc-panel"><TableOfContents embedded headings={headings} headerOffset={headerOffset} title="목차" docTitle={docTitle ?? undefined}
          docIcon={docIcon ?? undefined} scrollRootSelector={scrollRootSelector} onNavigate={() => setIsOpen(false)} /></div>
      </div>
    </Modal>
  </>;
}
