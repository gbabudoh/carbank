import { useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

/** Decides which card in a list of cars is playing its video. */
export function useCardPlayback(listings: { id: string }[]) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const scrollIndex = useRef(0);
  const focused = useIsFocused();
  const activeId = chosenId ?? listings[0]?.id;

  const play = (id: string) => {
    setChosenId(id);
    setPaused(false);
  };

  // Two cards can be fully visible at once, so the playing one is picked by
  // how far down the list we are. That lets every card have its turn,
  // including the first and last.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (listings.length === 0) return;
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const range = contentSize.height - layoutMeasurement.height;
    const progress = range > 0 ? Math.min(1, Math.max(0, contentOffset.y / range)) : 0;
    const index = Math.min(listings.length - 1, Math.floor(progress * listings.length));
    // Small movements must not undo a tap; only reaching another car does
    if (index === scrollIndex.current) return;
    scrollIndex.current = index;
    play(listings[index].id);
  };

  const propsFor = (id: string) => ({
    isActive: id === activeId,
    playing: id === activeId && !paused && focused,
    onPlay: play,
    onPause: () => setPaused(true),
  });

  return { onScroll, propsFor };
}
