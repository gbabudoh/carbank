import type { RemoteTrack, VideoTrack } from 'livekit-client';

// Phone half of the call's camera and sound handling. See callMedia.tsx.

type LiveKitNative = typeof import('@livekit/react-native');

// Loaded on first use, not at startup: Expo Go does not contain this native
// code, and importing it there would crash the whole app instead of one call.
let livekit: LiveKitNative | null = null;

export async function prepareCallMedia(): Promise<string | null> {
  try {
    if (!livekit) {
      const lib: LiveKitNative = require('@livekit/react-native');
      lib.registerGlobals();
      livekit = lib;
    }
    await livekit.AudioSession.startAudioSession();
    return null;
  } catch {
    return 'Video calls need the full CarBank app. They do not work in Expo Go.';
  }
}

export function releaseCallMedia() {
  livekit?.AudioSession.stopAudioSession().catch(() => {});
}

/** Phones play call sound by themselves. */
export function playRemoteAudio(_track: RemoteTrack): () => void {
  return () => {};
}

interface Props {
  track: VideoTrack;
  fit: 'contain' | 'cover';
  mirror?: boolean;
}

export function CallVideo({ track, fit, mirror = false }: Props) {
  if (!livekit) return null;
  const { VideoView } = livekit;
  return (
    <VideoView
      style={{ width: '100%', height: '100%' }}
      videoTrack={track}
      objectFit={fit}
      mirror={mirror}
    />
  );
}
