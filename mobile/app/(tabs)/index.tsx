import { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Colors, Gradients, Elevation, Spacing, FontSize, BorderRadius,
} from '../../constants/theme';
import ScreenBackground from '../../components/ui/ScreenBackground';
import { formatLocation } from '../../constants/nigeria';
import { getFeed } from '../../services/api';
import { useAuthStore } from '../../store/auth';
import { CarListing, CONDITION_LABELS } from '../../types/car';

function formatPrice(naira: string) {
  return '₦' + Number(naira).toLocaleString();
}

function FeedCard({ item, isActive }: { item: CarListing; isActive: boolean }) {
  const videoRef = useRef<Video>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(true);

  // Only the card nearest the viewport centre plays, so we are not
  // decoding several streams — or burning metered data — at once.
  useEffect(() => {
    if (isActive) {
      videoRef.current?.playAsync();
    } else {
      videoRef.current?.pauseAsync();
      setMuted(true);
    }
  }, [isActive]);

  const openDetails = () => router.push(`/listing/${item.id}`);

  return (
    <View style={styles.card}>
      <TouchableOpacity activeOpacity={0.95} onPress={openDetails} style={styles.videoFrame}>
        <Video
          ref={videoRef}
          source={{ uri: item.exteriorVideoUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode={ResizeMode.COVER}
          isLooping
          isMuted={muted}
          onLoad={() => {
            setReady(true);
            setFailed(false);
          }}
          onError={() => setFailed(true)}
        />

        {!ready && (
          <View style={styles.videoOverlay} pointerEvents="none">
            {failed ? (
              <>
                <Ionicons name="videocam-off-outline" size={30} color={Colors.textDim} />
                <Text style={styles.videoOverlayText}>Video unavailable</Text>
              </>
            ) : (
              <ActivityIndicator color={Colors.accent} />
            )}
          </View>
        )}

        <LinearGradient
          colors={Gradients.scrim}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.frameScrim}
          pointerEvents="none"
        />

        <View style={styles.conditionChip}>
          <Text style={styles.conditionText}>{CONDITION_LABELS[item.condition]}</Text>
        </View>

        {/* Engine sound is a real buying signal, so it needs to be one tap away */}
        {ready && (
          <TouchableOpacity
            style={styles.muteBtn}
            onPress={() => setMuted((m) => !m)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name={muted ? 'volume-mute' : 'volume-high'}
              size={16}
              color={Colors.text}
            />
          </TouchableOpacity>
        )}

        {item.customDutyPaid && (
          <View style={styles.dutyChip}>
            <Ionicons name="shield-checkmark" size={12} color={Colors.onAccent} />
            <Text style={styles.dutyText}>Duty Paid</Text>
          </View>
        )}
      </TouchableOpacity>

      <View style={styles.infoRow}>
        <View style={styles.pill}>
          <Text style={styles.priceText}>{formatPrice(item.priceNaira)}</Text>
          <Text style={styles.specText}>
            {item.year} {item.make} {item.model}
          </Text>
          <Text style={styles.metaText}>
            {formatLocation(item.state, item.lga, item.area, { short: true })} ·{' '}
            {item.mileageKm.toLocaleString()} km
          </Text>
        </View>

        {item.seller.tier !== 'BASIC' && (
          <View style={styles.proBadge}>
            <Text style={styles.proBadgeText}>{item.seller.tier}</Text>
          </View>
        )}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.actionBtn, Elevation.accent]}
          activeOpacity={0.9}
          onPress={() => router.push(`/call/${item.id}`)}
        >
          <LinearGradient
            colors={Gradients.accent}
            locations={Gradients.accentStops}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.actionFill}
          >
            <Ionicons name="videocam" size={19} color={Colors.onAccent} />
            <Text style={styles.actionLabel}>Video Call</Text>
          </LinearGradient>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, styles.msgBtn, Elevation.sm]}
          activeOpacity={0.85}
          onPress={openDetails}
        >
          <Ionicons name="chatbubble" size={17} color={Colors.text} />
          <Text style={[styles.actionLabel, styles.msgLabel]}>Details</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function FeedScreen() {
  const user = useAuthStore((s) => s.user);
  const [listings, setListings] = useState<CarListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    try {
      const data = await getFeed(user?.state, 1, user?.lga);
      setListings(data.listings);
      setActiveId((cur) => cur ?? data.listings[0]?.id ?? null);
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

  // A card occupies well over half the viewport, so at a 70% threshold
  // exactly one qualifies — that is the one we play.
  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems.length > 0) {
      setActiveId(viewableItems[0].item.id);
    }
  }).current;

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 70 }).current;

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
        renderItem={({ item }) => <FeedCard item={item} isActive={item.id === activeId} />}
        showsVerticalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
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

  card: { paddingHorizontal: Spacing.md, marginBottom: Spacing.xl },
  videoFrame: {
    width: '100%',
    // Portrait, but short enough that specs, buttons and the top of the
    // next card all stay in view — which is what signals scrollability.
    aspectRatio: 4 / 5,
    borderRadius: BorderRadius.xxl,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceSunken,
    borderWidth: 1,
    borderColor: Colors.hairline,
    ...Elevation.md,
  },
  videoOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceSunken,
  },
  videoOverlayText: { color: Colors.textDim, fontSize: FontSize.sm, fontWeight: '600' },
  frameScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '30%' },

  conditionChip: {
    position: 'absolute',
    top: Spacing.md,
    left: Spacing.md,
    backgroundColor: 'rgba(255,255,255,0.93)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  conditionText: { color: Colors.text, fontSize: FontSize.xs, fontWeight: '700' },
  muteBtn: {
    position: 'absolute',
    top: Spacing.md,
    right: Spacing.md,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.93)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dutyChip: {
    position: 'absolute',
    bottom: Spacing.md,
    left: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.accent,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  dutyText: { color: Colors.onAccent, fontSize: FontSize.xs, fontWeight: '700' },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
  },
  pill: { flex: 1, marginRight: Spacing.sm },
  priceText: { color: Colors.accent, fontSize: FontSize.xl, fontWeight: '800', letterSpacing: -0.5 },
  specText: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700', marginTop: 2 },
  metaText: { color: Colors.textMuted, fontSize: FontSize.sm, marginTop: 2 },
  proBadge: {
    backgroundColor: Colors.gold,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.xs,
  },
  proBadgeText: { color: Colors.text, fontWeight: '800', fontSize: FontSize.xs },

  actions: { flexDirection: 'row', marginTop: Spacing.md, gap: Spacing.sm },
  actionBtn: { flex: 1, borderRadius: BorderRadius.md, overflow: 'hidden' },
  actionFill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    gap: Spacing.xs,
  },
  msgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    gap: Spacing.xs,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  actionLabel: { color: Colors.onAccent, fontWeight: '700', fontSize: FontSize.md },
  msgLabel: { color: Colors.text },

  emptyText: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '700', marginTop: Spacing.md },
  emptySubtext: { color: Colors.textMuted, fontSize: FontSize.md, marginTop: Spacing.xs },
});
