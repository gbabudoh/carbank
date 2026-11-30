import { View, Image, StyleSheet, Dimensions } from 'react-native';
import { Colors } from '../../constants/theme';

const { width: W, height: H } = Dimensions.get('window');

const CAR = require('../../assets/images/cars/car_edited.png');
const VAN = require('../../assets/images/cars/van_edited.png');
const TRANSPORT = require('../../assets/images/cars/transport_edited.png');

/**
 * Scattered rather than evenly tiled — a strict grid reads as a repeating
 * texture, which draws attention to itself. Sizes and offsets are
 * proportional so the layout holds across screen sizes.
 */
const MARKS = [
  { src: CAR, size: 0.62, x: -0.12, y: 0.06, rotate: '-8deg', opacity: 0.07 },
  { src: VAN, size: 0.44, x: 0.66, y: 0.17, rotate: '6deg', opacity: 0.055 },
  { src: TRANSPORT, size: 0.5, x: 0.2, y: 0.33, rotate: '-3deg', opacity: 0.045 },
  { src: VAN, size: 0.38, x: -0.06, y: 0.52, rotate: '10deg', opacity: 0.05 },
  { src: CAR, size: 0.78, x: 0.42, y: 0.63, rotate: '-5deg', opacity: 0.075 },
  { src: TRANSPORT, size: 0.4, x: 0.02, y: 0.82, rotate: '4deg', opacity: 0.04 },
];

export default function CarPattern({ opacity = 1 }: { opacity?: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
      {MARKS.map((m, i) => {
        const size = W * m.size;
        return (
          <Image
            key={i}
            source={m.src}
            // Black line art goes grey and muddy over the emerald canvas,
            // so it is tinted into the palette instead.
            tintColor={Colors.accent}
            style={{
              position: 'absolute',
              width: size,
              height: size,
              left: W * m.x,
              top: H * m.y,
              opacity: m.opacity,
              transform: [{ rotate: m.rotate }],
              resizeMode: 'contain',
            }}
          />
        );
      })}
    </View>
  );
}
