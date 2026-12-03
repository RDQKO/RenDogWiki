import type { CSSProperties } from 'react';

/** A local glyph only: listing a video must never fetch its original file. */
export default function VideoThumbnail({
  size = 88,
  className,
}: {
  size?: number | string;
  className?: string;
}) {
  const style: CSSProperties = {
    display: 'inline-grid',
    placeItems: 'center',
    width: size,
    height: size,
    maxWidth: '100%',
    maxHeight: '100%',
    flexShrink: 0,
    borderRadius: 8,
    fontSize: typeof size === 'number' ? Math.round(size * 0.48) : 48,
    lineHeight: 1,
  };

  return <span className={className} style={style} role="img" aria-label="영상">🎬</span>;
}
