'use client';

import dynamic from 'next/dynamic';

const WikiPageInner = dynamic(() => import('@/components/wiki/WikiPageInner'), { ssr: false });

export default function WikiClient() {
  return <WikiPageInner user={null} />;
}
