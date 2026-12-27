import { useCallback, useState } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Colors, Elevation, Spacing, FontSize, BorderRadius } from '../constants/theme';
import ScreenBackground from '../components/ui/ScreenBackground';
import GradientButton from '../components/ui/GradientButton';
import { usePagedList } from '../components/listing/usePagedList';
import { formatPrice } from '../constants/nigeria';
import { getMyListings, markSold } from '../services/api';
import { useAuthStore } from '../store/auth';
import { OwnListing } from '../types/car';

const STATUS: Record<OwnListing['status'], { label: string; color: string; tint: string }> = {
  live: { label: 'Live', color: Colors.accent, tint: Colors.accentTintStrong },
  unpaid: { label: 'Not paid', color: Colors.goldText, tint: Colors.goldTint },
  expired: { label: 'Expired', color: Colors.error, tint: Colors.errorTint },
  removed: { label: 'Removed by CarBank', color: Colors.error, tint: Colors.errorTint },
  sold: { label: 'Sold', color: Colors.textMuted, tint: Colors.surfaceLight },
};

function statusNote(car: OwnListing) {
  if (car.status === 'live') {
    const days = Math.ceil((new Date(car.expiresAt).getTime() - Date.now()) / 86_400_000);
    return `${days} ${days === 1 ? 'day' : 'days'} left`;
  }
  if (car.status === 'unpaid') return 'Buyers cannot see this car yet';
  if (car.status === 'expired') return 'List it again from the Sell tab';
  return '';
}

function MyCar({ car, onSold }: { car: OwnListing; onSold: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const status = STATUS[car.status];
  const note = statusNote(car);

  const confirmSold = async () => {
    setSaving(true);
    setError('');
    try {
      await markSold(car.id);
      setConfirming(false);
      onSold();
    } catch {
      setError('Could not update this car. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity
        onPress={() => router.push(`/listing/${car.id}`)}
        // Buyers cannot open a removed car, and neither can its seller
        disabled={car.status === 'removed'}
        accessibilityRole="link"
        activeOpacity={0.7}
      >
        <View style={styles.row}>
          <Text style={styles.title}>{car.year} {car.make} {car.model}</Text>
          <View style={[styles.chip, { backgroundColor: status.tint }]}>
            <Text style={[styles.chipText, { color: status.color }]}>{status.label}</Text>
          </View>
        </View>
        <View style={styles.row}>
          <Text style={styles.price}>{formatPrice(car.priceNaira)}</Text>
          <Text style={styles.note}>{note}</Text>
        </View>
      </TouchableOpacity>
      {car.status === 'removed' && !!car.removedReason && (
        <Text style={styles.error}>Reason: {car.removedReason}</Text>
      )}

      {car.status === 'live' && !confirming && (
        <GradientButton
          label="Mark as sold"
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
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

export default function MyCars() {
  const user = useAuthStore((s) => s.user);
  const refreshUser = useAuthStore((s) => s.refreshUser);
  const { items, loading, error, reload, loadMore } = usePagedList(getMyListings);

  const refresh = useCallback(() => {
    reload();
    refreshUser();
  }, [reload, refreshUser]);
  useFocusEffect(refresh);

  const used = user?.activeListings ?? 0;
  const max = user?.maxActiveListings;
  const isDealer = !!user && user.tier !== 'BASIC';

  return (
    <ScreenBackground>
      <FlatList
        data={items}
        keyExtractor={(car) => car.id}
        renderItem={({ item }) => <MyCar car={item} onSold={refresh} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.summary}>
            <Text style={styles.slots}>
              {max == null ? `${used} live, no limit` : `${used} of ${max} slots used`}
            </Text>
            {max != null && (
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${Math.min(100, (used / max) * 100)}%` }]} />
              </View>
            )}
            {isDealer && (
              <GradientButton
                label="View my catalogue"
                size="md"
                onPress={() => router.push(`/dealer/${user.id}`)}
              />
            )}
          </View>
        }
        ListEmptyComponent={
          loading ? null : (
            <Text style={styles.empty}>{error || 'You have not listed any cars yet'}</Text>
          )
        }
        ListFooterComponent={loading ? <ActivityIndicator color={Colors.accent} /> : null}
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.md, paddingBottom: Spacing.xl, gap: Spacing.md },
  summary: { gap: Spacing.sm },
  slots: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '800' },
  bar: { height: 8, borderRadius: 4, backgroundColor: Colors.borderStrong, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: Colors.accent },
  empty: { color: Colors.textMuted, fontSize: FontSize.md, textAlign: 'center', padding: Spacing.lg },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    ...Elevation.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  title: { flex: 1, color: Colors.text, fontSize: FontSize.md, fontWeight: '700' },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  chipText: { fontSize: FontSize.xs, fontWeight: '700' },
  price: { color: Colors.accent, fontSize: FontSize.lg, fontWeight: '800', marginTop: 2 },
  note: { flexShrink: 1, color: Colors.textMuted, fontSize: FontSize.sm, textAlign: 'right' },
  action: { marginTop: Spacing.md },
  question: { color: Colors.text, fontSize: FontSize.sm, fontWeight: '600', marginBottom: Spacing.sm },
  confirmRow: { flexDirection: 'row', gap: Spacing.sm },
  half: { flex: 1 },
  error: { color: Colors.error, fontSize: FontSize.sm, marginTop: Spacing.sm },
});
