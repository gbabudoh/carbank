import { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, TextInput, Alert,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Video, ResizeMode } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Colors, Gradients, Elevation, Spacing, FontSize, BorderRadius,
} from '../../constants/theme';
import ScreenBackground from '../../components/ui/ScreenBackground';
import { formatLocation } from '../../constants/nigeria';
import { getListing, sendMessage } from '../../services/api';
import { CarListing, CONDITION_LABELS } from '../../types/car';

function formatPrice(naira: string) {
  return '₦' + Number(naira).toLocaleString();
}

function initials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function ListingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [listing, setListing] = useState<CarListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeVideo, setActiveVideo] = useState<'exterior' | 'interior'>('exterior');
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    getListing(id).then(setListing).finally(() => setLoading(false));
  }, [id]);

  // Each tab is a different source, so the load state has to start over.
  useEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
  }, [activeVideo]);

  const handleSendMessage = async () => {
    if (!message.trim() || !listing) return;
    setSending(true);
    try {
      await sendMessage({ listingId: listing.id, receiverId: listing.sellerId, content: message });
      setMessage('');
      Alert.alert('Sent', 'Your message has been sent to the seller.');
    } catch {
      Alert.alert('Error', 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <ScreenBackground>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.accent} />
        </View>
      </ScreenBackground>
    );
  }

  if (!listing) {
    return (
      <ScreenBackground>
        <View style={styles.center}>
          <Text style={styles.errorText}>Listing not found</Text>
        </View>
      </ScreenBackground>
    );
  }

  const videoUrl = activeVideo === 'exterior' ? listing.exteriorVideoUrl : listing.interiorVideoUrl;

  const specs = [
    { label: 'Year', value: String(listing.year), icon: 'calendar-outline' as const },
    { label: 'Mileage', value: `${listing.mileageKm.toLocaleString()} km`, icon: 'speedometer-outline' as const },
    {
      label: 'Owners',
      value: listing.previousOwners === 1 ? '1st Owner' : `${listing.previousOwners} owners`,
      icon: 'people-outline' as const,
    },
    {
      label: 'Location',
      value: formatLocation(listing.state, listing.lga, listing.area, { short: true }),
      icon: 'location-outline' as const,
    },
  ];

  return (
    <ScreenBackground>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Video — aspect-ratio frame so it scales with width instead of
            fighting a fixed pixel height */}
        <View style={styles.videoFrame}>
          <Video
            key={activeVideo}
            source={{ uri: videoUrl }}
            style={StyleSheet.absoluteFill}
            resizeMode={ResizeMode.COVER}
            useNativeControls
            isLooping
            onLoad={() => {
              setVideoReady(true);
              setVideoFailed(false);
            }}
            onError={() => setVideoFailed(true)}
          />

          {!videoReady && (
            <View style={styles.videoOverlay} pointerEvents="none">
              {videoFailed ? (
                <>
                  <Ionicons name="videocam-off-outline" size={34} color={Colors.textDim} />
                  <Text style={styles.videoOverlayText}>Video unavailable</Text>
                </>
              ) : (
                <ActivityIndicator color={Colors.accent} />
              )}
            </View>
          )}
        </View>

        <View style={styles.segment}>
          {(['exterior', 'interior'] as const).map((tab) => {
            const active = activeVideo === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                activeOpacity={0.8}
                onPress={() => setActiveVideo(tab)}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {tab === 'exterior' ? 'Exterior & Engine' : 'Interior & AC'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.price}>{formatPrice(listing.priceNaira)}</Text>
        <Text style={styles.title}>
          {listing.year} {listing.make} {listing.model}
        </Text>
        <View style={styles.locationRow}>
          <Ionicons name="location" size={13} color={Colors.textMuted} />
          <Text style={styles.locationText}>
            {formatLocation(listing.state, listing.lga, listing.area)}
          </Text>
        </View>

        <View style={styles.badgeRow}>
          <View style={[styles.badge, { backgroundColor: Colors.accentTint }]}>
            <Ionicons name="shield-checkmark" size={13} color={Colors.accent} />
            <Text style={[styles.badgeText, { color: Colors.accent }]}>VIN Verified</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: Colors.goldTint }]}>
            <Text style={[styles.badgeText, { color: Colors.goldText }]}>
              {CONDITION_LABELS[listing.condition]}
            </Text>
          </View>
          {listing.customDutyPaid && (
            <View style={[styles.badge, { backgroundColor: Colors.accentTint }]}>
              <Ionicons name="checkmark-circle" size={13} color={Colors.accent} />
              <Text style={[styles.badgeText, { color: Colors.accent }]}>Duty Paid</Text>
            </View>
          )}
        </View>

        <View style={styles.grid}>
          {specs.map((s, i) => (
            <View
              key={s.label}
              style={[
                styles.gridItem,
                i % 2 === 0 && styles.gridItemRight,
                i < 2 && styles.gridItemBottom,
              ]}
            >
              <View style={styles.gridLabelRow}>
                <Ionicons name={s.icon} size={13} color={Colors.textDim} />
                <Text style={styles.gridLabel}>{s.label}</Text>
              </View>
              <Text style={styles.gridValue}>{s.value}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionHeading}>Seller</Text>
        <View style={styles.sellerCard}>
          <LinearGradient
            colors={Gradients.accent}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.sellerAvatar}
          >
            <Text style={styles.sellerInitials}>{initials(listing.seller.fullName)}</Text>
          </LinearGradient>

          <View style={styles.sellerInfo}>
            <View style={styles.sellerNameRow}>
              <Text style={styles.sellerName}>{listing.seller.fullName}</Text>
              {listing.seller.tier !== 'BASIC' && (
                <View style={styles.proBadge}>
                  <Text style={styles.proBadgeText}>{listing.seller.tier}</Text>
                </View>
              )}
            </View>
            <Text style={styles.sellerMeta}>
              {listing.seller.state} · {((listing.seller.responseRate ?? 1) * 100).toFixed(0)}% response rate
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.callBtn, Elevation.accent]}
          activeOpacity={0.9}
          onPress={() => router.push(`/call/${listing.id}`)}
        >
          <LinearGradient
            colors={Gradients.accent}
            locations={Gradients.accentStops}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.callBtnFill}
          >
            <Ionicons name="videocam" size={21} color={Colors.onAccent} />
            <Text style={styles.callBtnText}>Video Call Seller</Text>
          </LinearGradient>
        </TouchableOpacity>

        <Text style={styles.sectionHeading}>Message seller</Text>
        <View style={styles.messageBox}>
          <TextInput
            style={styles.messageInput}
            placeholder="Is this still available?"
            placeholderTextColor={Colors.textDim}
            value={message}
            onChangeText={setMessage}
            multiline
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!message.trim() || sending) && styles.sendBtnOff]}
            onPress={handleSendMessage}
            disabled={sending || !message.trim()}
          >
            <Ionicons name="send" size={18} color={Colors.onAccent} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.xxl },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText: { color: Colors.error, fontSize: FontSize.lg, fontWeight: '600' },

  videoFrame: {
    width: '100%',
    aspectRatio: 16 / 9,
    marginTop: Spacing.md,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    backgroundColor: '#0B0F17',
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

  segment: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.full,
    padding: 4,
    marginTop: Spacing.md,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
  },
  segmentBtnActive: { backgroundColor: Colors.surface, ...Elevation.sm },
  segmentText: { color: Colors.textMuted, fontSize: FontSize.sm, fontWeight: '600' },
  segmentTextActive: { color: Colors.text, fontWeight: '700' },

  price: {
    color: Colors.accent,
    fontSize: FontSize.hero,
    fontWeight: '800',
    letterSpacing: -1,
    marginTop: Spacing.lg,
  },
  title: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '700', marginTop: 2 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  locationText: { color: Colors.textMuted, fontSize: FontSize.sm },

  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.md },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  badgeText: { fontSize: FontSize.xs, fontWeight: '700' },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: Spacing.lg,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.hairline,
    overflow: 'hidden',
    ...Elevation.sm,
  },
  gridItem: { width: '50%', padding: Spacing.md },
  // Single hairlines between cells, instead of each cell drawing its own
  // border and doubling up on the shared edges.
  gridItemRight: { borderRightWidth: 1, borderRightColor: Colors.hairline },
  gridItemBottom: { borderBottomWidth: 1, borderBottomColor: Colors.hairline },
  gridLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  gridLabel: { color: Colors.textDim, fontSize: FontSize.xs, fontWeight: '600' },
  gridValue: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700', marginTop: 5 },

  sectionHeading: {
    color: Colors.textDim,
    fontSize: FontSize.xs,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  sellerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: Spacing.md,
    ...Elevation.sm,
  },
  sellerAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sellerInitials: { color: Colors.onAccent, fontWeight: '800', fontSize: FontSize.md },
  sellerInfo: { flex: 1 },
  sellerNameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  sellerName: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700' },
  sellerMeta: { color: Colors.textMuted, fontSize: FontSize.sm, marginTop: 2 },
  proBadge: {
    backgroundColor: Colors.gold,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  proBadgeText: { color: Colors.text, fontWeight: '800', fontSize: 10 },

  callBtn: { marginTop: Spacing.lg, borderRadius: BorderRadius.md, overflow: 'hidden' },
  callBtnFill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: Spacing.sm,
  },
  callBtnText: { color: Colors.onAccent, fontSize: FontSize.md, fontWeight: '700' },

  messageBox: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.hairline,
    alignItems: 'flex-end',
    paddingLeft: Spacing.md,
    paddingVertical: 5,
    ...Elevation.sm,
  },
  messageInput: {
    flex: 1,
    color: Colors.text,
    fontSize: FontSize.md,
    paddingVertical: 10,
    maxHeight: 90,
  },
  sendBtn: {
    backgroundColor: Colors.accent,
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    margin: 5,
  },
  sendBtnOff: { opacity: 0.4 },
});
