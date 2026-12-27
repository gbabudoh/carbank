import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
// Controls sit over live video, so they stay light-on-dark
import {
  DarkColors as Colors, Gradients, Spacing, FontSize, BorderRadius,
} from '../../constants/theme';
import HeaderBack, { goBack } from '../../components/ui/HeaderBack';
import GradientButton from '../../components/ui/GradientButton';
import { useCall } from '../../services/livekit';
import { useRingtone } from '../../services/ringtone';
import { CallVideo } from '../../services/callMedia';

const WARN_SECONDS = 120;

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Counts down to the end of the call, once a second. */
function TimeLeft({ endsAt, onTimeUp }: { endsAt: number; onTimeUp: () => void }) {
  const secondsUntil = () => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  const [left, setLeft] = useState(secondsUntil);

  useEffect(() => {
    const timer = setInterval(() => {
      const next = secondsUntil();
      setLeft(next);
      if (next === 0) onTimeUp();
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt, onTimeUp]);

  const ending = left <= WARN_SECONDS;
  return (
    <View style={[styles.timer, ending && styles.timerEnding]}>
      <Ionicons name="time-outline" size={14} color={ending ? '#0F172A' : Colors.text} />
      <Text style={[styles.timerText, ending && styles.timerTextEnding]}>{clock(left)} left</Text>
    </View>
  );
}

interface ControlProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  off?: boolean;
  danger?: boolean;
  disabled?: boolean;
}

function Control({ icon, label, onPress, off, danger, disabled }: ControlProps) {
  return (
    <TouchableOpacity
      style={[styles.control, off && styles.controlOff, danger && styles.controlEnd, disabled && styles.dim]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons
        name={icon}
        size={24}
        color={off ? '#0F172A' : '#FFFFFF'}
        style={danger && styles.hangUpIcon}
      />
    </TouchableOpacity>
  );
}

export default function CallScreen() {
  // `roomId` is the listing the call is about; `answer` is set for sellers
  const { roomId, answer } = useLocalSearchParams<{ roomId: string; answer?: string }>();
  const insets = useSafeAreaInsets();
  const call = useCall(roomId, answer);
  useRingtone('outgoing', call.phase === 'ringing');
  const leave = () => goBack(`/listing/${roomId}`);

  const over = call.phase === 'ended';
  const live = call.phase === 'live';

  const status =
    call.phase === 'connecting' ? 'Connecting...'
    : call.phase === 'ringing' ? `Calling ${call.otherName}...`
    : !call.otherOnline ? `Waiting for ${call.otherName} to connect...`
    : `${call.otherName}'s camera is off`;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <LinearGradient
        colors={Gradients.auth}
        locations={Gradients.authStops}
        style={StyleSheet.absoluteFill}
      />

      {live && call.remoteVideo && (
        <View style={styles.remote}>
          <CallVideo track={call.remoteVideo} fit="contain" />
        </View>
      )}

      {over ? (
        <View style={styles.center}>
          <View style={styles.avatar}>
            <Ionicons name={call.failed ? 'alert' : 'call'} size={34} color={Colors.text} />
          </View>
          <Text style={styles.title}>{call.message}</Text>
          <View style={styles.overActions}>
            {!call.isSeller && (
              <GradientButton
                label="Message seller instead"
                onPress={() => router.replace(`/listing/${roomId}`)}
              />
            )}
            <GradientButton label="Go back" variant="outline" onPress={leave} />
          </View>
        </View>
      ) : (
        !(live && call.remoteVideo) && (
          <View style={styles.center} pointerEvents="none">
            <View style={styles.avatar}>
              <Ionicons name="person" size={38} color={Colors.text} />
            </View>
            <Text style={styles.title}>{status}</Text>
            {!live && <ActivityIndicator color={Colors.text} style={styles.spinner} />}
          </View>
        )
      )}

      <View style={[styles.topBar, { top: insets.top + Spacing.sm }]}>
        <HeaderBack onPress={leave} label={over ? 'Go back' : 'End call and go back'} />
        <Text style={styles.name} numberOfLines={1}>{live ? call.otherName : ''}</Text>
        {live && call.endsAt !== null && <TimeLeft endsAt={call.endsAt} onTimeUp={call.timeUp} />}
      </View>

      {!over && call.localVideo && (
        <View style={[styles.self, { top: insets.top + 64 }]}>
          <CallVideo track={call.localVideo} fit="cover" mirror={call.facing === 'user'} />
        </View>
      )}

      {!over && (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + Spacing.lg }]}>
          {!!call.notice && <Text style={styles.notice}>{call.notice}</Text>}
          <View style={styles.controls}>
            <Control
              icon={call.micOn ? 'mic' : 'mic-off'}
              label={call.micOn ? 'Mute microphone' : 'Turn microphone on'}
              off={!call.micOn}
              onPress={call.toggleMic}
              disabled={call.phase === 'connecting'}
            />
            <Control
              icon={call.cameraOn ? 'videocam' : 'videocam-off'}
              label={call.cameraOn ? 'Turn camera off' : 'Turn camera on'}
              off={!call.cameraOn}
              onPress={call.toggleCamera}
              disabled={call.phase === 'connecting'}
            />
            <Control
              icon="camera-reverse"
              label="Switch camera"
              onPress={call.flipCamera}
              disabled={!call.cameraOn}
            />
            <Control icon="call" label="End call" danger onPress={leave} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Gradients.auth[0] },
  remote: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000' },
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    marginBottom: Spacing.md,
  },
  title: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '700', textAlign: 'center' },
  spinner: { marginTop: Spacing.md },
  overActions: { width: '100%', maxWidth: 320, gap: Spacing.sm, marginTop: Spacing.lg },
  topBar: {
    position: 'absolute',
    left: Spacing.sm,
    right: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  name: { flex: 1, color: Colors.text, fontSize: FontSize.lg, fontWeight: '700' },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.overlay,
  },
  timerEnding: { backgroundColor: Colors.gold },
  timerText: { color: Colors.text, fontSize: FontSize.sm, fontWeight: '700' },
  timerTextEnding: { color: '#0F172A' },
  self: {
    position: 'absolute',
    right: Spacing.md,
    width: 104,
    height: 146,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    backgroundColor: '#000000',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  notice: {
    color: Colors.text,
    fontSize: FontSize.sm,
    textAlign: 'center',
    backgroundColor: Colors.overlay,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
  },
  controls: { flexDirection: 'row', gap: Spacing.md },
  control: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  controlOff: { backgroundColor: '#FFFFFF' },
  controlEnd: { backgroundColor: '#DC2626', borderColor: '#DC2626' },
  hangUpIcon: { transform: [{ rotate: '135deg' }] },
  dim: { opacity: 0.45 },
});
