'use client';
/* eslint-disable @next/next/no-img-element -- Preserve the existing direct-CDN image behavior. */

import React, { forwardRef } from 'react';
import PixelIcon from './PixelIcon';
import { useResolvedImage } from '@/components/image/ImageReplacementProvider';

/** Resolves a historical managed URL without changing editor content or layout. */
const ManagedImage = forwardRef<HTMLImageElement, React.ImgHTMLAttributes<HTMLImageElement> & { resolveReplacements?: boolean; pixelIcon?: boolean }>(function ManagedImage({ src, alt = '', pixelIcon, resolveReplacements = true, ...props }, ref) {
  const resolved = useResolvedImage(src);
  const url = resolveReplacements ? resolved : src;
  const image = <img {...props} ref={ref} src={url} alt={alt} />;
  return pixelIcon ? <PixelIcon key={url}>{image}</PixelIcon> : image;
});

export default ManagedImage;
