'use client';

import React, { useEffect, useRef } from 'react';
import styles from './Collapsible.module.css';
import CollapsibleIcon from './CollapsibleIcon';

export default function CollapsibleBlock({ title, defaultOpen = true, children }: {
  title?: string; defaultOpen?: boolean; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  // Native details keeps the reader's choice through unrelated React renders.
  useEffect(() => { if (ref.current) ref.current.open = defaultOpen; }, [defaultOpen]);
  return <details ref={ref} className={styles.region} data-wiki-collapsible open={defaultOpen}>
    <summary className={styles.summary}>
      <CollapsibleIcon name="chevron" className={styles.chevron} />
      <span className={styles.label}>{String(title ?? '').trim() || '펼침·접힘'}</span>
      <span className={styles.readerAction} aria-hidden="true">
        <span className={styles.whenClosed}>펼치기</span><span className={styles.whenOpen}>접기</span>
      </span>
    </summary>
    <div className={styles.body}>{children}</div>
  </details>;
}
