import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Elevation, Spacing, FontSize, BorderRadius } from '../constants/theme';
import ScreenBackground from '../components/ui/ScreenBackground';
import GradientButton from '../components/ui/GradientButton';
import MyCarCard from '../components/listing/MyCarCard';
import { usePagedList } from '../components/listing/usePagedList';
import { getMyListings, getPlans } from '../services/api';
import { useAuthStore } from '../store/auth';
import { Plan } from '../types/car';

export default function MyCars() {
  const user = useAuthStore((s) => s.user);
  const refreshUser = useAuthStore((s) => s.refreshUser);
  const { items, loading, error, reload, loadMore } = usePagedList(getMyListings);
  const [listingFee, setListingFee] = useState<number | null>(null);

  useEffect(() => {
    getPlans()
      .then((plans: Plan[]) =>
        setListingFee(plans.find((p) => p.billing === 'per_listing')?.priceNaira ?? null)
      )
      .catch(() => {}); // The checkout page still shows the price
  }, []);

  const refresh = useCallback(() => {
    reload();
    refreshUser();
  }, [reload, refreshUser]);
  useFocusEffect(refresh);

  const live = user?.activeListings ?? 0;
  const max = user?.maxActiveListings;
  const left = max == null ? null : Math.max(0, max - live);
  const isDealer = !!user && user.tier !== 'BASIC';

  return (
    <ScreenBackground>
      <FlatList
        data={items}
        keyExtractor={(car) => car.id}
        renderItem={({ item }) => (
          <MyCarCard car={item} fee={isDealer ? null : listingFee} onChanged={refresh} />
        )}
        onRefresh={refresh}
        refreshing={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.summary}>
            <View style={styles.counts}>
              <Text style={styles.live}>{max == null ? `${live} cars live` : `${live} of ${max} cars live`}</Text>
              {left !== null && (
                <Text style={[styles.left, left === 0 && styles.full]}>
                  {left === 0 ? 'Limit reached' : `Room for ${left} more`}
                </Text>
              )}
            </View>
            {max != null && (
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${Math.min(100, (live / max) * 100)}%` }]} />
              </View>
            )}
            <View style={styles.buttons}>
              <GradientButton
                label="Sell a car"
                icon={<Ionicons name="add" size={19} color={Colors.onAccent} />}
                size="md"
                onPress={() => router.push('/sell')}
                style={styles.button}
              />
              {isDealer && (
                <GradientButton
                  label="My dealer page"
                  variant="outline"
                  size="md"
                  onPress={() => router.push(`/dealer/${user.id}`)}
                  style={styles.button}
                />
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? null : (
            <View style={styles.empty}>
              <Ionicons name={error ? 'cloud-offline-outline' : 'car-outline'} size={44} color={Colors.textDim} />
              <Text style={styles.emptyText}>{error || 'You have not listed any cars yet'}</Text>
              {!!error && <GradientButton label="Try again" size="md" onPress={refresh} style={styles.retry} />}
            </View>
          )
        }
        ListFooterComponent={loading && items.length === 0 ? <ActivityIndicator color={Colors.accent} /> : null}
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.md, paddingBottom: Spacing.xl, gap: 12 },
  summary: {
    gap: 12, padding: Spacing.md, borderRadius: BorderRadius.xl, backgroundColor: Colors.surface, ...Elevation.sm,
  },
  counts: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.sm },
  live: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '800' },
  left: { color: Colors.textMuted, fontSize: FontSize.sm, fontWeight: '600' },
  full: { color: Colors.error },
  bar: { height: 8, borderRadius: 4, backgroundColor: Colors.surfaceSunken, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4, backgroundColor: Colors.accent },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { flex: 1 },
  empty: { alignItems: 'center', gap: Spacing.sm, padding: Spacing.xl },
  emptyText: { color: Colors.textMuted, fontSize: FontSize.md, textAlign: 'center' },
  retry: { minWidth: 150, marginTop: Spacing.sm },
});
