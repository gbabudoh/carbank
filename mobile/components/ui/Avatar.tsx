import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients } from '../../constants/theme';

interface Props {
  name: string;
  url?: string | null;
  size: number;
}

const initials = (name: string) =>
  name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';

/** Someone's picture or logo, or their initials when there is none. */
export default function Avatar({ name, url, size }: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);

  const round = { width: size, height: size, borderRadius: size / 2 };
  if (url && !failed) {
    return (
      <View style={[styles.frame, styles.edge, round]}>
        <Image
          source={{ uri: url }}
          style={styles.image}
          onError={() => setFailed(true)}
          accessibilityLabel={`Picture of ${name}`}
        />
      </View>
    );
  }
  return (
    <LinearGradient
      colors={Gradients.accent}
      locations={Gradients.accentStops}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.frame, round]}
    >
      <Text style={[styles.initials, { fontSize: size * 0.34 }]}>{initials(name)}</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surface },
  edge: { borderWidth: 1, borderColor: Colors.border },
  image: { width: '100%', height: '100%' },
  initials: { color: Colors.onAccent, fontWeight: '800' },
});
