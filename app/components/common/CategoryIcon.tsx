import Image from 'next/image';
import PixelIcon from './PixelIcon';
import type { SiteCategoryKey } from '@/wiki/lib/siteNavigation';
import { categoryIconImages } from './categoryIconImages';

const pixelIcons: readonly SiteCategoryKey[] = ['server', 'growth', 'trading', 'quests', 'collection', 'prices'];

/** Shared user-provided category artwork for the header and home cards. */
export default function CategoryIcon({ kind, size = 32, className }: {
  kind: SiteCategoryKey;
  size?: number;
  className?: string;
}) {
  const image = <Image src={categoryIconImages[kind]} alt="" aria-hidden="true"
    className={className} width={size} height={size} unoptimized
    data-category-icon={kind}
    style={{ display: 'block', flex: '0 0 auto', objectFit: 'contain', imageRendering: pixelIcons.includes(kind) ? 'pixelated' : 'auto' }} />;
  return size <= 32 && pixelIcons.includes(kind)
    ? <PixelIcon key={kind}>{image}</PixelIcon>
    : image;
}
