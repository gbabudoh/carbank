import { useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { Ionicons } from '@expo/vector-icons';
import { GOOGLE_CLIENT_ID, GOOGLE_IOS_CLIENT_ID } from '../../constants/config';
import { BorderRadius, Colors, FontSize, Spacing } from '../../constants/theme';
import type { GoogleButtonProps } from './GoogleButton';

// iPhone needs an ID of its own as well
export const googleAvailable = !!GOOGLE_CLIENT_ID && (Platform.OS !== 'ios' || !!GOOGLE_IOS_CLIENT_ID);

if (googleAvailable) {
  GoogleSignin.configure({
    webClientId: GOOGLE_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
  });
}

export default function GoogleButton({ onCredential, onError }: GoogleButtonProps) {
  const [busy, setBusy] = useState(false);

  const press = async () => {
    setBusy(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      // Forgets the last choice, so people can always pick another account
      await GoogleSignin.signOut();
      const res = await GoogleSignin.signIn();
      if (res.type !== 'success') return;
      if (res.data.idToken) onCredential(res.data.idToken);
      else onError('Google sign-in did not work. Please try again.');
    } catch (err) {
      const noPlay = isErrorWithCode(err) && err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE;
      onError(
        noPlay
          ? 'This phone needs Google Play services for Google sign-in.'
          : 'Google sign-in did not work. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <TouchableOpacity style={styles.button} onPress={press} disabled={busy} accessibilityRole="button">
      <Ionicons name="logo-google" size={18} color="#4285F4" />
      <Text style={styles.text}>Continue with Google</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    minHeight: 48,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  text: { color: Colors.text, fontSize: FontSize.md, fontWeight: '600' },
});
