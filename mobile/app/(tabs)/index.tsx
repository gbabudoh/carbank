import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, ActivityIndicator, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize } from '../../constants/theme';
import ScreenBackground from '../../components/ui/ScreenBackground';
import CarCard from '../../components/listing/CarCard';
import { useCardPlayback } from '../../components/listing/useCardPlayback';
import { getFeed } from '../../services/api';
import { useAuthStore } from '../../store/auth';
import { CarListing } from '../../types/car';

export default function FeedScreen() {
  const user = useAuthStore((s) => s.user);
  const [listings, setListings] = useState<CarListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const cards = useCardPlayback(listings);

  const loadFeed = useCallback(async () => {
    try {
      const data = await getFeed(user?.state, 1, user?.lga);
      setListings(data.listings);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [user?.state, user?.lga]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadFeed();
    setRefreshing(false);
  }, [loadFeed]);

  if (loading) {
    return (
      <ScreenBackground>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.accent} />
        </View>
      </ScreenBackground>
    );
  }

  if (listings.length === 0) {
    return (
      <ScreenBackground>
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Ionicons name="car-sport" size={48} color={Colors.accent} />
          </View>
          <Text style={styles.emptyText}>No cars in your area yet</Text>
          <Text style={styles.emptySubtext}>Be the first to list!</Text>
        </View>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <FlatList
        data={listings}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <CarCard item={item} {...cards.propsFor(item.id)} />}
        showsVerticalScrollIndicator={false}
        onScroll={cards.onScroll}
        scrollEventThrottle={100}
        contentContainerStyle={styles.listContent}
        style={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.accent}
            colors={[Colors.accent]}
          />
        }
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: 'transparent' },
  listContent: { paddingTop: Spacing.md, paddingBottom: Spacing.lg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: Colors.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },

  emptyText: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '700', marginTop: Spacing.md },
  emptySubtext: { color: Colors.textMuted, fontSize: FontSize.md, marginTop: Spacing.xs },
});
