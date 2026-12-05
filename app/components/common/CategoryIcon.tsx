import Image from 'next/image';
import type { SiteCategoryKey } from '@/wiki/lib/siteNavigation';
import { categoryIconImages } from './categoryIconImages';

/** The same illustrated inventory artwork is used in the header and home cards. */
export default function CategoryIcon({ kind, size = 32, className }: {
  kind: SiteCategoryKey;
  size?: number;
  className?: string;
}) {
  return <Image src={categoryIconImages[kind]} alt="" aria-hidden="true"
    className={className} width={size} height={size} unoptimized
    data-category-icon={kind}
    style={{ display: 'block', flex: '0 0 auto', objectFit: 'contain', imageRendering: kind === 'quests' || kind === 'collection' || kind === 'prices' ? 'pixelated' : 'auto' }} />;
}
