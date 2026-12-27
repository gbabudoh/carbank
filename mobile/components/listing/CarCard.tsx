import { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Video, ResizeMode, VideoFullscreenUpdate } from 'expo-av';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Colors, Gradients, Elevation, Spacing, FontSize, BorderRadius,
} from '../../constants/theme';
import VideoPlaceholder from '../video/VideoPlaceholder';
import SellerBadge from '../ui/SellerBadge';
import { VIDEO_ASPECT } from '../../constants/video';
import { formatLocation, formatPrice } from '../../constants/nigeria';
import { CarListing, CONDITION_LABELS } from '../../types/car';

interface Props {
  item: CarListing;
  isActive: boolean;
  /** Active, and neither paused by the buyer nor hidden behind another screen. */
  playing: boolean;
  onPlay: (id: string) => void;
  onPause: () => void;
  /** The page is already about this seller, so the card leaves them out. */
  inCatalogue?: boolean;
}

/** A car with its video, price and seller. Used by the feed and dealer catalogues. */
export default function CarCard({ item, isActive, playing, onPlay, onPause, inCatalogue }: Props) {
  const videoRef = useRef<Video>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(true);

  // Only one card plays at a time, so we are not decoding several
  // streams, or burning metered data, at once.
  const syncPlayback = () => {
    const video = videoRef.current;
    if (!video || !ready) return;
    // A quick pause after play rejects the play call, which is harmless
    (playing ? video.playAsync() : video.pauseAsync()).catch(() => {});
  };
  useEffect(syncPlayback, [playing, ready]);

  useEffect(() => {
    if (!isActive) setMuted(true);
  }, [isActive]);

  const openFullscreen = () => {
    onPlay(item.id);
    videoRef.current?.presentFullscreenPlayer().catch(() => {});
  };

  const isDealer = item.seller.tier !== 'BASIC';
  const openDetails = () => router.push(`/listing/${item.id}`);

  const onFramePress = () => {
    if (failed) openDetails();
    else if (playing) onPause();
    else onPlay(item.id);
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity
        activeOpacity={0.95}
        onPress={onFramePress}
        style={styles.videoFrame}
        accessibilityRole="button"
        accessibilityLabel={failed ? 'Open car details' : playing ? 'Pause video' : 'Play video'}
      >
        <Video
          ref={videoRef}
          source={{ uri: item.exteriorVideoUrl }}
          style={StyleSheet.absoluteFill}
          // Web sizes the inner <video> to its own pixels without this
          videoStyle={styles.videoFill}
          resizeMode={ResizeMode.CONTAIN}
          isLooping
          isMuted={muted}
          onLoad={() => {
            setReady(true);
            setFailed(false);
          }}
          onError={() => setFailed(true)}
          // Closing full screen can leave the video paused
          onFullscreenUpdate={({ fullscreenUpdate }) => {
            if (fullscreenUpdate === VideoFullscreenUpdate.PLAYER_DID_DISMISS) syncPlayback();
          }}
        />

        {!ready && <VideoPlaceholder failed={failed} />}

        {ready && (
          <LinearGradient
            colors={Gradients.scrim}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.frameScrim}
            pointerEvents="none"
          />
        )}

        {ready && !playing && (
          <View style={styles.playOverlay} pointerEvents="none">
            <View style={styles.playBtn}>
              <Ionicons name="play" size={26} color={Colors.accent} style={styles.playIcon} />
            </View>
          </View>
        )}

        <View style={styles.conditionChip}>
          <Text style={styles.conditionText}>{CONDITION_LABELS[item.condition]}</Text>
        </View>

        {/* Engine sound is a real buying signal, so it needs to be one tap away */}
        {ready && (
          <>
            <TouchableOpacity
              style={[styles.frameBtn, styles.muteBtn]}
              onPress={() => setMuted((m) => !m)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={muted ? 'Turn sound on' : 'Turn sound off'}
            >
              <Ionicons
                name={muted ? 'volume-mute' : 'volume-high'}
                size={16}
                color={Colors.text}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.frameBtn, styles.fullscreenBtn]}
              onPress={openFullscreen}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Watch full screen"
            >
              <Ionicons name="expand" size={16} color={Colors.text} />
            </TouchableOpacity>
          </>
        )}

        {item.customDutyPaid && (
          <View style={styles.dutyChip}>
            <Ionicons name="shield-checkmark" size={12} color={Colors.onAccent} />
            <Text style={styles.dutyText}>Duty Paid</Text>
          </View>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.infoRow}
        activeOpacity={0.7}
        onPress={openDetails}
        accessibilityRole="link"
      >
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

        {!inCatalogue && (
          <TouchableOpacity
            style={styles.seller}
            disabled={!isDealer}
            onPress={() => router.push(`/dealer/${item.seller.id}`)}
            accessibilityRole={isDealer ? 'link' : undefined}
            accessibilityLabel={isDealer ? `See all cars from ${item.seller.fullName}` : undefined}
          >
            <SellerBadge tier={item.seller.tier} />
            <Text style={[styles.sellerName, isDealer && styles.dealerName]} numberOfLines={2}>
              {item.seller.fullName}
            </Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>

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

const styles = StyleSheet.create({
  card: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.lg,
    padding: Spacing.sm,
    paddingBottom: Spacing.md,
    borderRadius: BorderRadius.xxl,
    backgroundColor: Colors.surface,
    ...Elevation.md,
  },
  videoFill: { width: '100%', height: '100%' },
  videoFrame: {
    width: '100%',
    aspectRatio: VIDEO_ASPECT,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    backgroundColor: Gradients.auth[0],
  },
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
  playOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  playBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.93)',
    alignItems: 'center',
    justifyContent: 'center',
    ...Elevation.md,
  },
  // The triangle looks off-centre without this
  playIcon: { marginLeft: 3 },
  muteBtn: { top: Spacing.md },
  fullscreenBtn: { bottom: Spacing.md },
  frameBtn: {
    position: 'absolute',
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
    paddingHorizontal: Spacing.sm,
  },
  pill: { flex: 1, marginRight: Spacing.sm },
  // Capped so a long business name wraps instead of squeezing the price
  seller: { alignItems: 'flex-end', maxWidth: '42%' },
  sellerName: {
    color: Colors.text,
    fontSize: FontSize.sm,
    fontWeight: '600',
    textAlign: 'right',
    marginTop: 4,
  },
  dealerName: { color: Colors.accent, textDecorationLine: 'underline' },
  priceText: { color: Colors.accent, fontSize: FontSize.xl, fontWeight: '800', letterSpacing: -0.5 },
  specText: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700', marginTop: 2 },
  metaText: { color: Colors.textMuted, fontSize: FontSize.sm, marginTop: 2 },

  actions: {
    flexDirection: 'row',
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.sm,
    gap: Spacing.sm,
  },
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
});
