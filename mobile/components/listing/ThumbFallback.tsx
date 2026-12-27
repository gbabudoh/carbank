import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gradients } from '../../constants/theme';

const CAR = require('../../assets/images/cars/auth_hero_car.png');

/** Shown until the car's own picture is ready, or when its video is missing. */
export default function ThumbFallback() {
  return (
    <LinearGradient colors={Gradients.auth} locations={Gradients.authStops} style={styles.fill}>
      <View style={styles.car}>
        <Image source={CAR} style={styles.image} resizeMode="contain" accessible={false} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  car: { width: '84%', aspectRatio: 1200 / 440 },
  image: { width: '100%', height: '100%' },
});

export const thumbFill = StyleSheet.absoluteFill;
