import { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Gradients } from '../../constants/theme';

/** Deep emerald backdrop shared by the sign-in and register screens. */
export default function AuthBackground({ children }: { children: ReactNode }) {
  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <LinearGradient
        colors={Gradients.auth}
        locations={Gradients.authStops}
        style={StyleSheet.absoluteFill}
      />
      {/* Full-bleed diagonal light, so there is no shape edge to see */}
      <LinearGradient
        colors={Gradients.authSheen}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.1, y: 0.6 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Gradients.auth[0] },
  content: { flex: 1 },
});
