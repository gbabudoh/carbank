import { useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Gradients, Elevation, Spacing, FontSize, BorderRadius } from '../../constants/theme';
import ScreenBackground from '../../components/ui/ScreenBackground';
import Avatar from '../../components/ui/Avatar';
import SellerBadge from '../../components/ui/SellerBadge';
import CarCard from '../../components/listing/CarCard';
import { useCardPlayback } from '../../components/listing/useCardPlayback';
import { usePagedList } from '../../components/listing/usePagedList';
import { getDealerCatalogue } from '../../services/api';

type Dealer = Awaited<ReturnType<typeof getDealerCatalogue>>['dealer'];

/** Every live car from one dealer. */
export default function DealerCatalogue() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [dealer, setDealer] = useState<Dealer | null>(null);

  const load = useCallback(async (page: number) => {
    const data = await getDealerCatalogue(id, page);
    setDealer(data.dealer);
    return data;
  }, [id]);
  const { items, total, loading, error, loadMore, reload } = usePagedList(load);
  const cards = useCardPlayback(items);

  useEffect(() => {
    reload();
  }, [reload]);

  if (!dealer) {
    return (
      <ScreenBackground>
        <View style={styles.center}>
          {error
            ? <Text style={styles.message}>{error}</Text>
            : <ActivityIndicator size="large" color={Colors.accent} />}
        </View>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <CarCard item={item} inCatalogue {...cards.propsFor(item.id)} />}
        onScroll={cards.onScroll}
        scrollEventThrottle={100}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <LinearGradient
            colors={Gradients.header}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.banner}
          >
            <View style={styles.who}>
              <View style={styles.ring}>
                <Avatar name={dealer.fullName} url={dealer.avatarUrl} size={64} />
              </View>
              <View style={styles.names}>
                <Text style={styles.name}>{dealer.fullName}</Text>
                <SellerBadge tier={dealer.tier} />
              </View>
            </View>
            <View style={styles.facts}>
              <Ionicons name="location" size={13} color="#6EE7B7" />
              <Text style={styles.fact}>
                {[dealer.lga, dealer.state].filter(Boolean).join(', ')}
              </Text>
              <Text style={styles.fact}>· {Math.round(dealer.responseRate * 100)}% response rate</Text>
            </View>
            <Text style={styles.count}>{total} {total === 1 ? 'car' : 'cars'} for sale</Text>
          </LinearGradient>
        }
        ListEmptyComponent={
          loading ? null : <Text style={styles.message}>No cars for sale right now</Text>
        }
        ListFooterComponent={loading ? <ActivityIndicator color={Colors.accent} /> : null}
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  message: { color: Colors.textMuted, fontSize: FontSize.md, textAlign: 'center' },
  list: { paddingTop: Spacing.md, paddingBottom: Spacing.xl },
  banner: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.lg,
    padding: Spacing.lg,
    borderRadius: BorderRadius.xxl,
    alignItems: 'flex-start',
    gap: Spacing.sm,
    ...Elevation.md,
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  ring: { borderRadius: 35, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
  names: { flex: 1, alignItems: 'flex-start', gap: 6 },
  name: { color: Colors.onAccent, fontSize: FontSize.xl, fontWeight: '800', letterSpacing: -0.4 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  fact: { color: 'rgba(255,255,255,0.82)', fontSize: FontSize.sm },
  count: { color: Colors.onAccent, fontSize: FontSize.md, fontWeight: '700' },
});
