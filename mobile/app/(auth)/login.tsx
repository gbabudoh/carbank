import { useState } from 'react';
import { isAxiosError } from 'axios';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform,
  ScrollView, Image, useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { Colors, Spacing, FontSize, BorderRadius, FocusRing } from '../../constants/theme';
import { login } from '../../services/api';
import { useAuthStore } from '../../store/auth';
import AuthBackground from '../../components/ui/AuthBackground';
import SocialSignIn from '../../components/auth/SocialSignIn';

const HERO_CAR = require('../../assets/images/cars/auth_hero_car.png');
const HERO_RATIO = 1200 / 440;

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { width, height } = useWindowDimensions();
  const heroWidth = Math.min(width * 0.94, 460);
  const setUser = useAuthStore((s) => s.setUser);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    setLoading(true);
    try {
      const data = await login(email, password);
      setUser(data.user);
      router.replace('/(tabs)');
    } catch (err) {
      const suspended = isAxiosError(err) && err.response?.data?.code === 'SUSPENDED';
      Alert.alert('Error', suspended ? err.response!.data.error : 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthBackground>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
          <Text style={styles.logo}>CarBank</Text>
          <Text style={styles.subtitle}>Buy & sell cars with video trust</Text>

          {/* Dropped on short windows so the form keeps the space */}
          {height >= 600 && (
            <Image
              source={HERO_CAR}
              style={[styles.hero, { width: heroWidth, height: heroWidth / HERO_RATIO }]}
              resizeMode="contain"
              accessible={false}
            />
          )}

          <View style={styles.card}>
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor={Colors.textDim}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor={Colors.textDim}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />

            <TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading}>
              <Text style={styles.buttonText}>{loading ? 'Signing in...' : 'Sign In'}</Text>
            </TouchableOpacity>

            <SocialSignIn />
          </View>

          <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
            <Text style={styles.link}>Don't have an account? <Text style={styles.linkStrong}>Register</Text></Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </AuthBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xxl,
  },
  logo: {
    fontSize: FontSize.hero,
    fontWeight: '800',
    color: Colors.onAccent,
    textAlign: 'center',
    marginBottom: Spacing.xs,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: FontSize.md,
    color: 'rgba(255,255,255,0.78)',
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  hero: { alignSelf: 'center', marginBottom: Spacing.md },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    shadowColor: '#0F172A',
    shadowOpacity: 0.3,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  input: {
    ...FocusRing,
    backgroundColor: Colors.surface,
    color: Colors.text,
    fontSize: FontSize.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 14,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  button: {
    backgroundColor: Colors.accent,
    paddingVertical: 16,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    marginTop: Spacing.xs,
    shadowColor: Colors.accent,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  buttonText: { color: '#FFFFFF', fontSize: FontSize.lg, fontWeight: '700' },
  link: { color: 'rgba(255,255,255,0.78)', textAlign: 'center', marginTop: Spacing.lg, fontSize: FontSize.md },
  linkStrong: { color: Colors.onAccent, fontWeight: '700' },
});
