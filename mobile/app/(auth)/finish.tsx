import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BorderRadius, Colors, FocusRing, FontSize, Spacing } from '../../constants/theme';
import { NIGERIAN_STATES, lgasFor } from '../../constants/nigeria';
import { signInWith } from '../../services/api';
import { getSocialStep, setSocialStep } from '../../services/socialStep';
import { useAuthStore } from '../../store/auth';
import { socialError } from '../../components/auth/SocialSignIn';
import AuthBackground from '../../components/ui/AuthBackground';
import HeaderBack from '../../components/ui/HeaderBack';
import SelectField from '../../components/ui/SelectField';

/** What is still needed after Google or Apple: a new user's details, or an old account's password. */
export default function FinishScreen() {
  const [step] = useState(getSocialStep);
  const [fullName, setFullName] = useState(step?.step === 'details' ? step.name : '');
  const [phone, setPhone] = useState('');
  const [state, setState] = useState('');
  const [lga, setLga] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const setUser = useAuthStore((s) => s.setUser);
  const insets = useSafeAreaInsets();

  useEffect(() => () => setSocialStep(null), []);

  // Opened directly, or the page was refreshed
  if (!step) return <Redirect href="/(auth)/login" />;
  const isNew = step.step === 'details';
  const provider = step.provider === 'apple' ? 'Apple' : 'Google';

  const handleContinue = async () => {
    const name = fullName.trim();
    const digits = phone.replace(/[^\d+]/g, '');
    if (isNew && name.length < 2) return setError('Please enter your full name.');
    if (isNew && digits.length < 10) return setError('Please enter a valid phone number.');
    if (isNew && (!state || !lga)) return setError('Please select your state and local government.');
    if (!isNew && !password) return setError('Please enter your CarBank password.');

    setError('');
    setLoading(true);
    try {
      const result = await signInWith(
        step.provider,
        step.credential,
        isNew ? { details: { fullName: name, phone: digits, state, lga } } : { password },
      );
      if (result.step) {
        setError(`Please go back and sign in with ${provider} again.`);
        return;
      }
      setUser(result.user);
      router.replace('/(tabs)');
    } catch (err) {
      setError(socialError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthBackground>
      <ScrollView
        contentContainerStyle={[styles.inner, { paddingTop: insets.top + Spacing.sm }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.backRow}>
          <HeaderBack fallback="/(auth)/login" />
        </View>

        <Text style={styles.title}>{isNew ? 'Almost done' : 'Welcome back'}</Text>
        <Text style={styles.subtitle}>
          {isNew
            ? `Signed in with ${provider} as ${step.email}. Just a few details left.`
            : `${step.email} already has a CarBank account. Enter its password once to link ${provider}. Next time, ${provider} is enough.`}
        </Text>

        <View style={styles.card}>
          {isNew ? (
            <>
              <TextInput style={styles.input} placeholder="Full Name" placeholderTextColor={Colors.textDim} value={fullName} onChangeText={setFullName} />
              <TextInput style={styles.input} placeholder="Phone (e.g. 08012345678)" placeholderTextColor={Colors.textDim} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
              <View style={styles.selectGap}>
                <SelectField
                  label="State"
                  value={state}
                  options={NIGERIAN_STATES}
                  placeholder="Select your state"
                  onChange={(next) => {
                    setState(next);
                    setLga('');
                  }}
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
            </>
          ) : (
            <TextInput
              style={styles.input}
              placeholder="CarBank password"
              placeholderTextColor={Colors.textDim}
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={handleContinue}
              secureTextEntry
              autoFocus
            />
          )}

          {!!error && <Text style={styles.error}>{error}</Text>}

          <TouchableOpacity style={styles.button} onPress={handleContinue} disabled={loading}>
            <Text style={styles.buttonText}>
              {loading ? 'Please wait...' : isNew ? 'Create Account' : 'Link and Sign In'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </AuthBackground>
  );
}

const styles = StyleSheet.create({
  inner: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl },
  backRow: { marginBottom: Spacing.sm, marginLeft: -Spacing.sm },
  title: { fontSize: FontSize.xxl, fontWeight: '800', color: Colors.onAccent, letterSpacing: -0.5 },
  subtitle: { fontSize: FontSize.md, color: 'rgba(255,255,255,0.78)', marginTop: Spacing.xs, marginBottom: Spacing.lg },
  card: { backgroundColor: Colors.surface, borderRadius: BorderRadius.xl, padding: Spacing.lg },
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
  error: { color: Colors.error, fontSize: FontSize.sm, marginBottom: Spacing.md },
  button: { backgroundColor: Colors.accent, paddingVertical: 16, borderRadius: BorderRadius.md, alignItems: 'center' },
  buttonText: { color: Colors.onAccent, fontSize: FontSize.lg, fontWeight: '700' },
});
