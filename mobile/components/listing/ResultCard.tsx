import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Elevation, FontSize, Gradients, Spacing } from '../../constants/theme';
import { VIDEO_ASPECT } from '../../constants/video';
import { formatLocation, formatPrice } from '../../constants/nigeria';
import { CarListing, CONDITION_LABELS, carTitle } from '../../types/car';
import SellerBadge from '../ui/SellerBadge';
import CarThumb from './CarThumb';

/** A car in the search results: small enough to compare several at once. */
export default function ResultCard({ item }: { item: CarListing }) {
  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => router.push(`/listing/${item.id}`)}
      accessibilityRole="link"
      accessibilityLabel={`${carTitle(item)}, ${formatPrice(item.priceNaira)}`}
    >
      <View style={styles.main}>
        <View style={styles.picture}>
          <CarThumb videoUrl={item.exteriorVideoUrl} />
          <View style={styles.condition}>
            <Text style={styles.conditionText}>{CONDITION_LABELS[item.condition]}</Text>
          </View>
        </View>

        <View style={styles.body}>
          <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit>{formatPrice(item.priceNaira)}</Text>
          <Text style={styles.title} numberOfLines={2}>{carTitle(item)}</Text>
          <View style={styles.fact}>
            <Ionicons name="location-outline" size={13} color={Colors.textDim} />
            <Text style={styles.factText} numberOfLines={1}>
              {formatLocation(item.state, item.lga, item.area, { short: true })}
            </Text>
          </View>
          <View style={styles.fact}>
            <Ionicons name="speedometer-outline" size={13} color={Colors.textDim} />
            <Text style={styles.factText} numberOfLines={1}>{item.mileageKm.toLocaleString()} km</Text>
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <SellerBadge tier={item.seller.tier} />
        <Text style={styles.sellerName} numberOfLines={1}>{item.seller.fullName}</Text>
        {item.customDutyPaid && (
          <View style={styles.fact}>
            <Ionicons name="checkmark-circle" size={14} color={Colors.accent} />
            <Text style={styles.duty}>Duty paid</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 10,
    marginBottom: 12,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.hairline,
    backgroundColor: Colors.surface,
    ...Elevation.sm,
  },
  main: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // The shape of the videos, so the whole car is in the picture
  picture: {
    width: '46%',
    maxWidth: 260,
    aspectRatio: VIDEO_ASPECT,
    borderRadius: 13,
    overflow: 'hidden',
    backgroundColor: Gradients.auth[0],
  },
  condition: {
    position: 'absolute',
    left: 6,
    top: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    backgroundColor: 'rgba(255,255,255,0.93)',
  },
  conditionText: { color: Colors.text, fontSize: FontSize.xs, fontWeight: '700' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  price: { color: Colors.accent, fontSize: FontSize.lg, fontWeight: '800', letterSpacing: -0.3 },
  title: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  factText: { flexShrink: 1, color: Colors.textMuted, fontSize: FontSize.sm },
  duty: { color: Colors.accent, fontSize: FontSize.sm, fontWeight: '600' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.hairline,
  },
  sellerName: { flex: 1, color: Colors.text, fontSize: FontSize.sm, fontWeight: '600' },
});
