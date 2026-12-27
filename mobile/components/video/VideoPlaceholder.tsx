import { View, Text, Image, ActivityIndicator, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients, Spacing, FontSize } from '../../constants/theme';

const PLACEHOLDER_CAR = require('../../assets/images/cars/auth_hero_car.png');

/** Covers a video frame while it loads, or when there is nothing to play. */
export default function VideoPlaceholder({ failed }: { failed: boolean }) {
  return (
    <View style={styles.overlay} pointerEvents="none">
      <LinearGradient
        colors={Gradients.auth}
        locations={Gradients.authStops}
        style={StyleSheet.absoluteFill}
      />
      {failed ? (
        <>
          {/* Sized by the wrapper: a bundled image otherwise keeps its
              own pixel height and pushes the label out of the frame */}
          <View style={styles.car}>
            <Image
              source={PLACEHOLDER_CAR}
              style={styles.image}
              resizeMode="contain"
              accessible={false}
            />
          </View>
          <Text style={styles.text}>Video unavailable</Text>
        </>
      ) : (
        <ActivityIndicator color={Colors.onAccent} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    // Keeps the label clear of the chips along the bottom of the frame
    paddingBottom: Spacing.xl,
  },
  car: { width: '62%', aspectRatio: 1200 / 440 },
  image: { width: '100%', height: '100%' },
  text: { color: 'rgba(255,255,255,0.78)', fontSize: FontSize.sm, fontWeight: '600' },
});
