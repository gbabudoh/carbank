import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Elevation, FontSize, Gradients, Spacing } from '../../constants/theme';
import { VIDEO_ASPECT } from '../../constants/video';
import { formatPrice } from '../../constants/nigeria';
import { ConversationCar as Car, carTitle } from '../../types/car';
import CarThumb from '../listing/CarThumb';

const STATUS: Record<Car['status'], { label: string; text: string; tint: string }> = {
  live: { label: 'For sale', text: Colors.accent, tint: Colors.accentTint },
  sold: { label: 'Sold', text: Colors.goldText, tint: Colors.goldTint },
  unavailable: { label: 'Not on sale', text: Colors.textMuted, tint: Colors.surfaceLight },
};

/** The car a conversation is about. Opens its page. */
export default function ConversationCar({ car }: { car: Car }) {
  const status = STATUS[car.status];

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      disabled={!car.canOpen}
      onPress={() => router.push(`/listing/${car.id}`)}
      accessibilityRole="link"
      accessibilityLabel={`${carTitle(car)}, ${formatPrice(car.priceNaira)}, ${status.label}`}
    >
      <View style={styles.picture}>
        <CarThumb videoUrl={car.exteriorVideoUrl} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>{carTitle(car)}</Text>
        <Text style={styles.price} numberOfLines={1}>{formatPrice(car.priceNaira)}</Text>
        <View style={[styles.status, { backgroundColor: status.tint }]}>
          <Text style={[styles.statusText, { color: status.text }]}>{status.label}</Text>
        </View>
      </View>
      {car.canOpen && <Ionicons name="chevron-forward" size={18} color={Colors.textDim} />}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    margin: Spacing.md,
    marginBottom: 0,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.hairline,
    backgroundColor: Colors.surface,
    ...Elevation.md,
  },
  picture: {
    width: 116,
    aspectRatio: VIDEO_ASPECT,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Gradients.auth[0],
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700' },
  price: { color: Colors.accent, fontSize: FontSize.md, fontWeight: '800' },
  status: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.full, marginTop: 2 },
  statusText: { fontSize: FontSize.xs, fontWeight: '700' },
});
