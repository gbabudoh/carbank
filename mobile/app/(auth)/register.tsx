import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing, FontSize, BorderRadius, FocusRing } from '../../constants/theme';
import { register } from '../../services/api';
import { useAuthStore } from '../../store/auth';
import { NIGERIAN_STATES, lgasFor } from '../../constants/nigeria';
import HeaderBack, { goBack } from '../../components/ui/HeaderBack';
import AuthBackground from '../../components/ui/AuthBackground';
import SocialSignIn from '../../components/auth/SocialSignIn';
import SelectField from '../../components/ui/SelectField';

export default function RegisterScreen() {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [state, setState] = useState('');
  const [lga, setLga] = useState('');
  const [loading, setLoading] = useState(false);
  const setUser = useAuthStore((s) => s.setUser);
  const insets = useSafeAreaInsets();

  // Changing state invalidates whatever LGA was picked under the old one.
  const handleStateChange = (next: string) => {
    setState(next);
    setLga('');
  };

  const handleRegister = async () => {
    if (!fullName || !phone || !email || !password) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    if (!state || !lga) {
      Alert.alert('Error', 'Please select your state and local government');
      return;
    }
    setLoading(true);
    try {
      const data = await register({ fullName, phone, email, password, state, lga });
      setUser(data.user);
      router.replace('/(tabs)');
    } catch {
      Alert.alert('Error', 'Registration failed. Email or phone may already be in use.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthBackground>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.inner, { paddingTop: insets.top + Spacing.sm }]}
      >
        <View style={styles.backRow}>
          <HeaderBack fallback="/(auth)/login" />
        </View>

        <Text style={styles.title}>Join CarBank</Text>
        <Text style={styles.subtitle}>Real car videos. Live video calls. Deal directly with sellers.</Text>

        <View style={styles.card}>
          <TextInput style={styles.input} placeholder="Full Name" placeholderTextColor={Colors.textDim} value={fullName} onChangeText={setFullName} />
          <TextInput style={styles.input} placeholder="Phone (e.g. 08012345678)" placeholderTextColor={Colors.textDim} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <TextInput style={styles.input} placeholder="Email" placeholderTextColor={Colors.textDim} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <TextInput style={styles.input} placeholder="Password (min 6 chars)" placeholderTextColor={Colors.textDim} value={password} onChangeText={setPassword} secureTextEntry />

          <View style={styles.selectGap}>
            <SelectField
              label="State"
              value={state}
              options={NIGERIAN_STATES}
              placeholder="Select your state"
              onChange={handleStateChange}
            />
          </View>

          <View style={styles.selectGap}>
            <SelectField
              label="Local Government"
              value={lga}
              options={lgasFor(state)}
              placeholder="Select your LGA"
              onChange={setLga}
              disabled={!state}
              disabledHint="Choose a state first"
            />
          </View>

          <TouchableOpacity style={styles.button} onPress={handleRegister} disabled={loading}>
            <Text style={styles.buttonText}>{loading ? 'Creating...' : 'Create Account'}</Text>
          </TouchableOpacity>

          <SocialSignIn />
        </View>

        <TouchableOpacity onPress={() => goBack('/(auth)/login')}>
          <Text style={styles.link}>Already have an account? <Text style={styles.linkStrong}>Sign In</Text></Text>
        </TouchableOpacity>
      </ScrollView>
    </AuthBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  inner: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl },
  backRow: { marginBottom: Spacing.sm, marginLeft: -Spacing.sm },
  title: { fontSize: FontSize.xxl, fontWeight: '800', color: Colors.onAccent, letterSpacing: -0.5 },
  subtitle: { fontSize: FontSize.md, color: 'rgba(255,255,255,0.78)', marginTop: Spacing.xs, marginBottom: Spacing.lg },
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
  label: { color: Colors.textMuted, fontSize: FontSize.sm, marginBottom: Spacing.xs },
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
  selectGap: { marginBottom: Spacing.md },
  button: {
    backgroundColor: Colors.accent,
    paddingVertical: 16,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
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
