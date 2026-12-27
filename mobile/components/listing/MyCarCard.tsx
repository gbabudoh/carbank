import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Elevation, FontSize, Gradients, Spacing } from '../../constants/theme';
import { VIDEO_ASPECT } from '../../constants/video';
import { formatPrice } from '../../constants/nigeria';
import { markSold, relist } from '../../services/api';
import { startPaystackPayment } from '../../services/paystack';
import { OwnListing, carTitle } from '../../types/car';
import GradientButton from '../ui/GradientButton';
import CarThumb from './CarThumb';

const STATUS: Record<OwnListing['status'], { label: string; color: string }> = {
  live: { label: 'Live', color: Colors.accent },
  unpaid: { label: 'Not paid', color: Colors.goldText },
  expired: { label: 'Expired', color: Colors.error },
  removed: { label: 'Removed', color: Colors.error },
  sold: { label: 'Sold', color: Colors.textMuted },
};
const SOON_DAYS = 3;

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function statusNote(car: OwnListing) {
  if (car.status === 'live') {
    const days = Math.ceil((new Date(car.expiresAt).getTime() - Date.now()) / 86_400_000);
    return { text: `${count(days, 'day')} left`, warn: days <= SOON_DAYS };
  }
  return { text: 'Hidden from buyers', warn: car.status !== 'sold' };
}

interface Props {
  car: OwnListing;
  /** What one car costs to put live, or null when a monthly plan covers it. */
  fee: number | null;
  onChanged: () => void;
}

/** One of the seller's own cars, with what they can do next. */
export default function MyCarCard({ car, fee, onChanged }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const status = STATUS[car.status];
  const note = statusNote(car);
  const hidden = car.status !== 'live';
  const canRelist = car.status === 'expired' || car.status === 'unpaid';

  const run = async (work: () => Promise<void>) => {
    setSaving(true);
    setError('');
    try {
      await work();
    } catch (err: any) {
      setError(err?.response?.data?.error ?? 'Could not update this car. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const confirmSold = () => run(async () => {
    await markSold(car.id);
    setConfirming(false);
    onChanged();
  });

  const putLive = () => run(async () => {
    const { requiresPayment } = await relist(car.id);
    if (!requiresPayment) {
      onChanged();
      return;
    }
    const payment = await startPaystackPayment('BASIC', car.id);
    router.push({ pathname: '/payment', params: { url: payment.checkoutUrl, reference: payment.reference } });
  });

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.main}
        onPress={() => router.push(`/listing/${car.id}`)}
        // Buyers cannot open a removed car, and neither can its seller
        disabled={car.status === 'removed'}
        accessibilityRole="link"
        accessibilityLabel={`${carTitle(car)}, ${status.label}`}
        activeOpacity={0.8}
      >
        <View style={styles.picture}>
          <View style={[styles.fill, hidden && styles.faded]}><CarThumb videoUrl={car.exteriorVideoUrl} /></View>
          <View style={styles.status}>
            <View style={[styles.dot, { backgroundColor: status.color }]} />
            <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
          </View>
        </View>

        <View style={styles.body}>
          <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit>{formatPrice(car.priceNaira)}</Text>
          <Text style={styles.title} numberOfLines={2}>{carTitle(car)}</Text>
          <Text style={[styles.note, note.warn && styles.warn]}>{note.text}</Text>
          {!!car.interest && (
            <View style={styles.interest}>
              <View style={styles.fact}>
                <Ionicons name="videocam-outline" size={14} color={Colors.textDim} />
                <Text style={styles.factText}>{count(car.interest.calls, 'call')}</Text>
              </View>
              <View style={styles.fact}>
                <Ionicons name="chatbubble-outline" size={13} color={Colors.textDim} />
                <Text style={styles.factText}>{count(car.interest.messages, 'message')}</Text>
              </View>
            </View>
          )}
        </View>
      </TouchableOpacity>

      {car.status === 'removed' && (
        <Text style={styles.error}>
          Removed by CarBank{car.removedReason ? `: ${car.removedReason}` : ''}
        </Text>
      )}

      {canRelist && (
        <GradientButton
          label={`${car.status === 'expired' ? 'Put live again' : 'Pay and put live'}${fee === null ? '' : ` for ₦${fee.toLocaleString()}`}`}
          size="md"
          loading={saving}
          onPress={putLive}
          style={styles.action}
        />
      )}
      {car.status === 'live' && !confirming && (
        <GradientButton
          label="Mark as sold"
          icon={<Ionicons name="checkmark-done" size={18} color={Colors.text} />}
          variant="outline"
          size="md"
          onPress={() => setConfirming(true)}
          style={styles.action}
        />
      )}
      {confirming && (
        <View style={styles.action}>
          <Text style={styles.question}>Take this car off CarBank as sold?</Text>
          <View style={styles.confirmRow}>
            <GradientButton
              label="Cancel" variant="outline" size="md" disabled={saving}
              onPress={() => setConfirming(false)} style={styles.half}
            />
            <GradientButton
              label="Yes, sold" size="md" loading={saving}
              onPress={confirmSold} style={styles.half}
            />
          </View>
        </View>
      )}
      {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 10, borderRadius: BorderRadius.xl, backgroundColor: Colors.surface, ...Elevation.sm },
  main: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  picture: {
    width: '46%',
    maxWidth: 260,
    aspectRatio: VIDEO_ASPECT,
    borderRadius: 13,
    overflow: 'hidden',
    backgroundColor: Gradients.auth[0],
  },
  fill: { ...StyleSheet.absoluteFillObject },
  faded: { opacity: 0.45 },
  status: {
    position: 'absolute',
    left: 6,
    top: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    backgroundColor: 'rgba(255,255,255,0.95)',
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: FontSize.xs, fontWeight: '800' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  price: { color: Colors.accent, fontSize: FontSize.lg, fontWeight: '800', letterSpacing: -0.3 },
  title: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700' },
  note: { color: Colors.textMuted, fontSize: FontSize.sm },
  warn: { color: Colors.goldText, fontWeight: '600' },
  interest: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2, marginTop: 2 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  factText: { color: Colors.textMuted, fontSize: FontSize.sm },
  action: { marginTop: 12 },
  question: { color: Colors.text, fontSize: FontSize.sm, fontWeight: '600', marginBottom: Spacing.sm },
  confirmRow: { flexDirection: 'row', gap: Spacing.sm },
  half: { flex: 1 },
  error: { color: Colors.error, fontSize: FontSize.sm, fontWeight: '600', marginTop: 10 },
});
