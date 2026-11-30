import { useState, useRef } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { Colors, Spacing, FontSize, BorderRadius } from '../../constants/theme';

interface Props {
  exteriorUrl: string;
  interiorUrl: string;
}

export default function DualVideoPlayer({ exteriorUrl, interiorUrl }: Props) {
  const [active, setActive] = useState<'exterior' | 'interior'>('exterior');
  const videoRef = useRef<Video>(null);
  const url = active === 'exterior' ? exteriorUrl : interiorUrl;

  return (
    <View style={styles.container}>
      <Video
        ref={videoRef}
        source={{ uri: url }}
        style={styles.video}
        resizeMode={ResizeMode.CONTAIN}
        useNativeControls
        isLooping
      />
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, active === 'exterior' && styles.tabActive]}
          onPress={() => setActive('exterior')}
        >
          <Text style={[styles.tabText, active === 'exterior' && styles.tabTextActive]}>
            Exterior & Engine
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, active === 'interior' && styles.tabActive]}
          onPress={() => setActive('interior')}
        >
          <Text style={[styles.tabText, active === 'interior' && styles.tabTextActive]}>
            Interior & AC
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: Colors.surfaceLight },
  video: { width: '100%', height: 280 },
  tabs: { flexDirection: 'row', backgroundColor: Colors.surface },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabActive: { borderBottomWidth: 2, borderBottomColor: Colors.accent },
  tabText: { color: Colors.textMuted, fontSize: FontSize.sm, fontWeight: '600' },
  tabTextActive: { color: Colors.accent },
});
