import { useEffect, useRef } from 'react';
import type { RemoteTrack, VideoTrack } from 'livekit-client';

// Web half of the call's camera and sound handling.
// callMedia.native.tsx is the phone half; keep the exports the same.

/** Returns why calls cannot work on this device, or null when ready. */
export async function prepareCallMedia(): Promise<string | null> {
  if (!navigator.mediaDevices?.getUserMedia) {
    return 'Video calls need a secure (https) connection in this browser.';
  }
  return null;
}

export function releaseCallMedia() {}

/** Browsers need an element to play sound through. Returns its cleanup. */
export function playRemoteAudio(track: RemoteTrack): () => void {
  const el = track.attach();
  el.style.display = 'none';
  document.body.appendChild(el);
  return () => {
    track.detach(el);
    el.remove();
  };
}

interface Props {
  track: VideoTrack;
  fit: 'contain' | 'cover';
  mirror?: boolean;
}

export function CallVideo({ track, fit, mirror = false }: Props) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      style={{
        width: '100%',
        height: '100%',
        objectFit: fit,
        transform: mirror ? 'scaleX(-1)' : undefined,
      }}
    />
  );
}
