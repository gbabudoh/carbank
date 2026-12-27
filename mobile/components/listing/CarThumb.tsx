import { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { getThumbnailAsync } from 'expo-video-thumbnails';
import ThumbFallback, { thumbFill } from './ThumbFallback';

// Pictures already made, so scrolling back does not fetch the video again
const made = new Map<string, string>();

/** A still picture taken from a car's video. */
export default function CarThumb({ videoUrl }: { videoUrl: string }) {
  const [uri, setUri] = useState(made.get(videoUrl));

  useEffect(() => {
    let current = true;
    setUri(made.get(videoUrl));
    if (!made.has(videoUrl)) {
      getThumbnailAsync(videoUrl, { time: 1000, quality: 0.6 })
        .then((picture) => {
          made.set(videoUrl, picture.uri);
          if (current) setUri(picture.uri);
        })
        .catch(() => {}); // The stand-in picture stays
    }
    return () => { current = false; };
  }, [videoUrl]);

  if (!uri) return <ThumbFallback />;
  return <Image source={{ uri }} style={thumbFill} resizeMode="cover" accessible={false} />;
}
