'use client';

import React, { useEffect, useRef } from 'react';

/**
 * Work with the already loaded image. Keep its original URL, alt, events and
 * intrinsic layout. Only fractional enlargement needs an intermediate bitmap.
 */
export default function PixelIcon({ children }: { children: React.ReactElement }) {
  const slot = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = slot.current;
    const image = host?.querySelector('img');
    if (!host || !image) return;

    const originalRendering = image.style.imageRendering;
    const originalOpacity = image.style.opacity;
    let overlay: HTMLCanvasElement | undefined;
    const reset = () => {
      overlay?.remove();
      overlay = undefined;
      image.style.opacity = originalOpacity;
      image.style.imageRendering = originalRendering;
    };

    const draw = () => {
      reset();
      const { naturalWidth: width, naturalHeight: height, currentSrc } = image;
      if (!image.complete || !width || !height || /\.(gif|svg|apng)(?:[?#]|$)/i.test(currentSrc)) return;

      const dpr = window.devicePixelRatio || 1;
      const scale = Math.min(
        Math.round(image.clientWidth * dpr) / width,
        Math.round(image.clientHeight * dpr) / height,
      );
      if (!scale) return;

      // Let the browser filter reductions. Integer multiples keep hard edges.
      image.style.imageRendering = scale < 1 ? 'auto' : 'pixelated';
      if (scale <= 1 || Number.isInteger(scale)) return;

      // E.g. 16 → 48 → 40. Use nearest neighbours for the integer step,
      // then let the browser smooth only the small remaining reduction.
      const multiple = Math.ceil(scale);
      const canvas = document.createElement('canvas');
      canvas.width = width * multiple;
      canvas.height = height * multiple;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.setAttribute('aria-hidden', 'true');
      Object.assign(canvas.style, {
        position: 'absolute', inset: '0', width: '100%', height: '100%',
        objectFit: 'contain', pointerEvents: 'none', imageRendering: 'auto',
        borderRadius: getComputedStyle(image).borderRadius,
      });
      host.appendChild(canvas);
      overlay = canvas;
      image.style.opacity = '0';
    };

    image.addEventListener('load', draw);
    image.addEventListener('error', reset);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(draw);
    if (observer) {
      const physical = typeof ResizeObserverEntry !== 'undefined' &&
        'devicePixelContentBoxSize' in ResizeObserverEntry.prototype;
      observer.observe(image, { box: physical ? 'device-pixel-content-box' : 'content-box' });
    } else {
      draw();
      window.addEventListener('resize', draw);
    }
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', draw);
      image.removeEventListener('load', draw);
      image.removeEventListener('error', reset);
      reset();
    };
  }, []);

  return <span ref={slot} style={{ position: 'relative', display: 'inline-grid', flex: 'none', verticalAlign: 'middle' }}>
    {children}
  </span>;
}
