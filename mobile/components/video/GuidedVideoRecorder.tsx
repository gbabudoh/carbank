import { useState, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
// Overlay chrome stays light-on-dark: it sits over live camera footage,
// which can be any brightness, so it does not follow the app theme.
import {
  DarkColors as Colors,
  Colors as AppColors,
  Spacing,
  FontSize,
  BorderRadius,
} from '../../constants/theme';
import { VIDEO_MAX_SECONDS } from '../../constants/video';

let CameraView: any = View;
let useCameraPermissions: any = () => [{ granted: false }, () => {}];

if (Platform.OS !== 'web') {
  const cam = require('expo-camera');
  CameraView = cam.CameraView;
  useCameraPermissions = cam.useCameraPermissions;
}

interface Props {
  type: 'exterior' | 'interior';
  onRecorded: (uri: string) => void;
}

const PROMPTS: Record<string, string[]> = {
  exterior: [
    'Walk around the front of the car',
    'Show the left side and tires',
    'Show the rear and tail lights',
    'Pop the hood - show the engine running',
  ],
  interior: [
    'Show the dashboard and odometer',
    'Show the infotainment screen',
    'Pan across the seats',
    'Show the AC blowing cold',
  ],
};

export default function GuidedVideoRecorder({ type, onRecorded }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [recording, setRecording] = useState(false);
  const [promptIndex, setPromptIndex] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const cameraRef = useRef<CameraView>(null);
  const timerRef = useRef<ReturnType<typeof setInterval>>();

  useEffect(() => {
    if (recording) {
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          const next = s + 1;
          if (next >= VIDEO_MAX_SECONDS) stopRecording();
          if (next % 8 === 0) setPromptIndex((i) => Math.min(i + 1, PROMPTS[type].length - 1));
          return next;
        });
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [recording]);

  const startRecording = async () => {
    setRecording(true);
    setSeconds(0);
    setPromptIndex(0);
    try {
      const video = await cameraRef.current?.recordAsync({ maxDuration: VIDEO_MAX_SECONDS });
      if (video?.uri) onRecorded(video.uri);
    } catch {}
  };

  const stopRecording = () => {
    setRecording(false);
    clearInterval(timerRef.current);
    cameraRef.current?.stopRecording();
  };

  if (!permission?.granted) {
    return (
      <View style={styles.permContainer}>
        <Text style={styles.permText}>Camera access needed to record car videos</Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
          <Text style={styles.permBtnText}>Grant Access</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView ref={cameraRef} style={styles.camera} mode="video" />

      <View style={styles.overlay}>
        <View style={styles.promptPill}>
          <Text style={styles.promptText}>{PROMPTS[type][promptIndex]}</Text>
        </View>

        <View style={styles.timerRow}>
          <View style={[styles.dot, recording && styles.dotActive]} />
          <Text style={styles.timerText}>{seconds}s / {VIDEO_MAX_SECONDS}s</Text>
        </View>

        <TouchableOpacity
          style={[styles.recordBtn, recording && styles.recordBtnActive]}
          onPress={recording ? stopRecording : startRecording}
        >
          <View style={recording ? styles.stopSquare : styles.recordCircle} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },
  overlay: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', paddingBottom: 40 },
  promptPill: {
    backgroundColor: 'rgba(21,28,40,0.85)',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
  },
  promptText: { color: Colors.text, fontSize: FontSize.md, fontWeight: '600' },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.md },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.textDim },
  dotActive: { backgroundColor: Colors.error },
  timerText: { color: Colors.text, fontSize: FontSize.md },
  recordBtn: {
    width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: Colors.text,
    justifyContent: 'center', alignItems: 'center',
  },
  recordBtnActive: { borderColor: Colors.error },
  recordCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: Colors.error },
  stopSquare: { width: 28, height: 28, borderRadius: 4, backgroundColor: Colors.error },
  permContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: AppColors.background, padding: Spacing.lg },
  permText: { color: AppColors.text, fontSize: FontSize.md, textAlign: 'center', marginBottom: Spacing.md },
  permBtn: { backgroundColor: AppColors.accent, paddingHorizontal: Spacing.lg, paddingVertical: 12, borderRadius: BorderRadius.md },
  permBtnText: { color: '#FFFFFF', fontWeight: '700' },
});
