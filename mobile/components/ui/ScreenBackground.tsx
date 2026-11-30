import { ReactNode } from 'react';
import { View, StyleSheet, Dimensions, ViewStyle, StyleProp } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients } from '../../constants/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface Props {
  children: ReactNode;
  /** Corner tint. 'none' keeps the wash completely flat. */
  bloom?: 'emerald' | 'gold' | 'none';
  style?: StyleProp<ViewStyle>;
}

export default function ScreenBackground({ children, bloom = 'emerald', style }: Props) {
  return (
    <View style={[styles.root, style]}>
      <LinearGradient
        colors={Gradients.canvas}
        locations={Gradients.canvasStops}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.7, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {bloom !== 'none' && (
        <LinearGradient
          colors={bloom === 'gold' ? Gradients.bloomWarm : Gradients.bloom}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.85, y: 0.85 }}
          style={styles.bloom}
          pointerEvents="none"
        />
      )}

      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  bloom: {
    position: 'absolute',
    top: -SCREEN_WIDTH * 0.45,
    right: -SCREEN_WIDTH * 0.35,
    width: SCREEN_WIDTH * 1.25,
    height: SCREEN_WIDTH * 1.25,
    borderRadius: SCREEN_WIDTH * 0.625,
  },
  content: { flex: 1 },
});
