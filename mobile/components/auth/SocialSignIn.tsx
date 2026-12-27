import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { isAxiosError } from 'axios';
import { router } from 'expo-router';
import { Colors, FontSize, Spacing } from '../../constants/theme';
import { signInWith, type SocialProvider } from '../../services/api';
import { setSocialStep } from '../../services/socialStep';
import { useAuthStore } from '../../store/auth';
import AppleButton, { appleAvailable } from './AppleButton';
import GoogleButton, { googleAvailable } from './GoogleButton';

export function socialError(err: unknown) {
  const message = isAxiosError(err) && err.response?.data?.error;
  return typeof message === 'string' ? message : 'Could not connect. Please try again.';
}

export default function SocialSignIn() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const setUser = useAuthStore((s) => s.setUser);

  if (!googleAvailable && !appleAvailable) return null;

  const handleCredential = async (provider: SocialProvider, credential: string, name = '') => {
    setError('');
    setBusy(true);
    try {
      const result = await signInWith(provider, credential);
      if (result.step) {
        const known = result.step === 'details' ? { ...result, name: result.name || name } : result;
        setSocialStep({ ...known, provider, credential });
        router.push('/(auth)/finish');
      } else {
        setUser(result.user);
        router.replace('/(tabs)');
      }
    } catch (err) {
      setError(socialError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <View style={styles.divider}>
        <View style={styles.line} />
        <Text style={styles.or}>or</Text>
        <View style={styles.line} />
      </View>
      <View style={styles.buttons}>
        {appleAvailable && (
          <AppleButton onCredential={(c, name) => handleCredential('apple', c, name)} onError={setError} />
        )}
        {googleAvailable && (
          <GoogleButton onCredential={(c) => handleCredential('google', c)} onError={setError} />
        )}
      </View>
      {busy && <Text style={styles.note}>Signing in...</Text>}
      {!!error && <Text style={[styles.note, styles.error]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  divider: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginVertical: Spacing.md },
  line: { flex: 1, height: 1, backgroundColor: Colors.border },
  or: { color: Colors.textMuted, fontSize: FontSize.sm },
  buttons: { gap: Spacing.sm },
  note: { color: Colors.textMuted, fontSize: FontSize.sm, textAlign: 'center', marginTop: Spacing.sm },
  error: { color: Colors.error },
});
