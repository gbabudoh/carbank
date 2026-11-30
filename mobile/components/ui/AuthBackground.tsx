import { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gradients } from '../../constants/theme';
import ScreenBackground from './ScreenBackground';
import CarPattern from './CarPattern';

export default function AuthBackground({ children }: { children: ReactNode }) {
  return (
    <ScreenBackground bloom="emerald">
      <CarPattern />

      {/* Softens the pattern toward the bottom so the form card is not
          competing with artwork directly behind it */}
      <LinearGradient
        colors={Gradients.fade}
        locations={Gradients.fadeStops}
        style={styles.dissolve}
        pointerEvents="none"
      />

      <View style={styles.content}>{children}</View>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  dissolve: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '38%',
  },
  content: { flex: 1 },
});
