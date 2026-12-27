import { createElement, useState } from 'react';
import ThumbFallback from './ThumbFallback';

/** A still picture taken from a car's video. Browsers can show one frame without playing it. */
export default function CarThumb({ videoUrl }: { videoUrl: string }) {
  const [readyUrl, setReadyUrl] = useState('');

  return (
    <>
      {readyUrl !== videoUrl && <ThumbFallback />}
      {createElement('video', {
        key: videoUrl,
        src: `${videoUrl}#t=1`,
        preload: 'metadata',
        muted: true,
        playsInline: true,
        tabIndex: -1,
        'aria-hidden': true,
        onLoadedData: () => setReadyUrl(videoUrl),
        style: {
          position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover',
          pointerEvents: 'none', opacity: readyUrl === videoUrl ? 1 : 0,
        },
      })}
    </>
  );
}
