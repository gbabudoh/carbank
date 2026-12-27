import { useEffect } from 'react';
import { Platform, Vibration } from 'react-native';
import { Audio } from 'expo-av';

const SOUNDS = {
  /** Heard by the seller being called. */
  incoming: require('../assets/sounds/ring.wav'),
  /** Heard by the buyer while they wait for an answer. */
  outgoing: require('../assets/sounds/ringback.wav'),
};

/** Loops a call tone for as long as `active` is true. */
export function useRingtone(kind: keyof typeof SOUNDS, active: boolean) {
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let sound: Audio.Sound | undefined;
    const isWeb = Platform.OS === 'web';
    const vibrate = kind === 'incoming' && !isWeb;

    const play = () => {
      if (!stopped) sound?.playAsync().catch(() => {});
    };

    const start = async () => {
      // An incoming call should be heard even with the iPhone silent switch on.
      // The calling tone leaves sound settings to the call itself.
      if (kind === 'incoming' && !isWeb) {
        await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
      }
      const created = await Audio.Sound.createAsync(SOUNDS[kind], { isLooping: true });
      if (stopped) {
        await created.sound.unloadAsync();
        return;
      }
      sound = created.sound;
      play();
    };

    if (vibrate) Vibration.vibrate([0, 600, 900], true);
    // Browsers stay silent until the page has been clicked, so the first
    // click or key press starts the tone if it was blocked
    if (isWeb) {
      window.addEventListener('pointerdown', play);
      window.addEventListener('keydown', play);
    }
    start().catch(() => {});

    return () => {
      stopped = true;
      if (vibrate) Vibration.cancel();
      if (isWeb) {
        window.removeEventListener('pointerdown', play);
        window.removeEventListener('keydown', play);
      }
      sound?.unloadAsync().catch(() => {});
    };
  }, [kind, active]);
}
