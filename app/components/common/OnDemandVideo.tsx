'use client';

import { useEffect, useRef, useState, type VideoHTMLAttributes } from 'react';
import VideoThumbnail from './VideoThumbnail';
import styles from './OnDemandVideo.module.css';

type Props = Omit<VideoHTMLAttributes<HTMLVideoElement>, 'src' | 'preload'> & { src: string };

/** Keep the MP4 out of the DOM until playback is explicitly requested. */
export default function OnDemandVideo(props: Props) {
  return <VideoSource key={props.src} {...props} />;
}

function VideoSource({ src, autoPlay = false, className, style, ...props }: Props) {
  const [requested, setRequested] = useState(false);
  const active = Boolean(src) && (autoPlay || requested);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    // Restore the source after React's development-only effect cleanup as well.
    if (video && !video.hasAttribute('src')) video.src = src;
    return () => {
      if (!video) return;
      // Removing a playing element alone can leave its range download running.
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [src, active]);

  if (!active) {
    return (
      <button
        type="button"
        className={[styles.placeholder, className].filter(Boolean).join(' ')}
        style={{
          ...style,
          width: !style?.width || style.width === 'auto' ? 640 : style.width,
          display: 'inline-grid',
          background: 'var(--rd-panel-soft, #f7fbf5)',
          color: 'var(--rd-brand-strong, #2c7a40)',
        }}
        contentEditable={false}
        aria-label="영상 재생"
        disabled={!src}
        onClick={() => setRequested(true)}
      >
        <VideoThumbnail size={64} />
        <span>영상 재생</span>
      </button>
    );
  }

  return (
    <video
      {...props}
      key={src}
      ref={videoRef}
      src={src}
      className={className}
      style={style}
      preload="none"
      autoPlay
    />
  );
}
