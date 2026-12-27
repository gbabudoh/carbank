import { useCallback } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

/** Runs `load` when the screen opens, then every few seconds while it is in view. */
export function useRefresh(load: () => void, everyMs: number) {
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') load();
      }, everyMs);
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') load();
      });
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [load, everyMs]),
  );
}
