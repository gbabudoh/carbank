import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, BorderRadius } from '../../constants/theme';
import { startCall, endCall } from '../../services/livekit';

export default function CallScreen() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const [connecting, setConnecting] = useState(true);
  const [callData, setCallData] = useState<{
    roomName: string;
    token: string;
    url: string;
    callId: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    startCall(roomId)
      .then((data) => {
        setCallData(data);
        setConnecting(false);
      })
      .catch(() => {
        setError('Failed to connect call');
        setConnecting(false);
      });
  }, [roomId]);

  const handleEndCall = async () => {
    if (callData?.callId) {
      try {
        await endCall(callData.callId);
      } catch {}
    }
    router.back();
  };

  if (connecting) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={Colors.accent} />
        <Text style={styles.statusText}>Connecting to seller...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <Ionicons name="alert-circle" size={64} color={Colors.error} />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.callArea}>
        {/* LiveKit video tracks render into this frame once the RN SDK is wired */}
        <View style={styles.videoFrame}>
          <Ionicons name="videocam" size={72} color={Colors.accent} />
          <Text style={styles.callText}>Live Video Call</Text>
          <Text style={styles.roomText}>Room: {callData?.roomName}</Text>
          <View style={styles.connectedChip}>
            <View style={styles.dot} />
            <Text style={styles.connectedText}>Token issued · {callData?.url}</Text>
          </View>
        </View>
      </View>

      <View style={styles.controls}>
        <TouchableOpacity
          style={[styles.controlBtn, muted && styles.controlBtnActive]}
          onPress={() => setMuted(!muted)}
        >
          <Ionicons
            name={muted ? 'mic-off' : 'mic'}
            size={22}
            color={muted ? '#FFFFFF' : Colors.text}
          />
        </TouchableOpacity>
        <TouchableOpacity style={styles.controlBtn}>
          <Ionicons name="camera-reverse" size={22} color={Colors.text} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.controlBtn, styles.endCallBtn]} onPress={handleEndCall}>
          <Ionicons name="call" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.controlBtn}>
          <Ionicons name="camera" size={22} color={Colors.text} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusText: { color: Colors.textMuted, fontSize: FontSize.md, marginTop: Spacing.md },
  errorText: { color: Colors.error, fontSize: FontSize.lg, fontWeight: '600', marginTop: Spacing.md },
  backBtn: {
    marginTop: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  backBtnText: { color: Colors.text, fontSize: FontSize.md, fontWeight: '600' },
  callArea: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  videoFrame: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  callText: { color: Colors.text, fontSize: FontSize.xl, fontWeight: '700', marginTop: Spacing.md },
  roomText: { color: Colors.textMuted, fontSize: FontSize.sm, marginTop: Spacing.xs },
  connectedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.accent },
  connectedText: { color: Colors.textMuted, fontSize: FontSize.xs },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
    paddingTop: Spacing.md,
  },
  controlBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlBtnActive: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  endCallBtn: { backgroundColor: Colors.error, borderColor: Colors.error },
});
