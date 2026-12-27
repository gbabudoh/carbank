import { useEffect, useRef, useState } from 'react';
import { AppState, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Elevation, Gradients, Spacing, FontSize, BorderRadius } from '../../constants/theme';
import { endCall, getIncomingCall, IncomingCallInfo } from '../../services/api';
import { useRingtone } from '../../services/ringtone';
import { useAuthStore } from '../../store/auth';
import { carTitle } from '../../types/car';

const CHECK_EVERY_MS = 4000;

/** Alerts a seller to a buyer's call, on whichever screen they are. */
export default function IncomingCall() {
  const userId = useAuthStore((s) => s.user?.id);
  const onCall = usePathname().startsWith('/call/');
  const insets = useSafeAreaInsets();
  const [call, setCall] = useState<IncomingCallInfo | null>(null);
  // Answered or declined here; the server may still list it for a moment
  const handled = useRef(new Set<string>());

  useEffect(() => {
    if (!userId || onCall) {
      setCall(null);
      return;
    }
    let stopped = false;
    const check = async () => {
      try {
        const next = await getIncomingCall();
        if (stopped) return;
        const shown = next && !handled.current.has(next.id) ? next : null;
        setCall((prev) => (prev?.id === shown?.id ? prev : shown));
      } catch {
        // Offline or signed out; try again on the next check
      }
    };
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    // Straight away when a call alert brings the app back to the front
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      stopped = true;
      sub.remove();
      clearInterval(timer);
    };
  }, [userId, onCall]);

  useRingtone('incoming', call !== null);

  if (!call) return null;

  const answer = () => {
    handled.current.add(call.id);
    setCall(null);
    router.push({ pathname: '/call/[roomId]', params: { roomId: call.listing.id, answer: call.id } });
  };
  const decline = () => {
    handled.current.add(call.id);
    setCall(null);
    endCall(call.id).catch(() => {});
  };

  return (
    <View style={[styles.banner, { top: insets.top + Spacing.sm }]} accessibilityRole="alert">
      <View style={styles.info}>
        <Text style={styles.label}>Incoming video call</Text>
        <Text style={styles.name} numberOfLines={1}>{call.callerName}</Text>
        <Text style={styles.car} numberOfLines={1}>
          {carTitle(call.listing)}
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.btn, styles.decline]}
        onPress={decline}
        accessibilityRole="button"
        accessibilityLabel="Decline call"
      >
        <Ionicons name="close" size={26} color="#FFFFFF" />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.btn, styles.answer]}
        onPress={answer}
        accessibilityRole="button"
        accessibilityLabel="Answer call"
      >
        <Ionicons name="videocam" size={24} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    left: Spacing.sm,
    right: Spacing.sm,
    zIndex: 100,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.xl,
    backgroundColor: Gradients.auth[0],
    ...Elevation.lg,
  },
  info: { flex: 1 },
  label: { color: '#6EE7B7', fontSize: FontSize.sm, fontWeight: '700' },
  name: { color: Colors.onAccent, fontSize: FontSize.lg, fontWeight: '800' },
  car: { color: 'rgba(255,255,255,0.78)', fontSize: FontSize.sm },
  btn: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  decline: { backgroundColor: '#DC2626' },
  answer: { backgroundColor: Colors.accentBright },
});
