import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Colors, Gradients, Elevation, Spacing, FontSize, BorderRadius,
} from '../../constants/theme';
import ScreenBackground from '../../components/ui/ScreenBackground';
import GradientButton from '../../components/ui/GradientButton';
import { useAuthStore } from '../../store/auth';
import { startPaystackPayment } from '../../services/paystack';

export default function ProfileScreen() {
  const { user, logout, loadUser } = useAuthStore();
  const [upgrading, setUpgrading] = useState(false);

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const handleUpgrade = async () => {
    setUpgrading(true);
    try {
      const payment = await startPaystackPayment('PRO');
      router.push({
        pathname: '/payment',
        params: { url: payment.checkoutUrl, reference: payment.reference },
      });
    } catch {
      Alert.alert('Error', 'Could not start upgrade payment');
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <View style={styles.header}>
          <LinearGradient
            colors={Gradients.accent}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.avatar}
          >
            <Text style={styles.avatarInitials}>
              {(user?.fullName || '?')
                .split(' ')
                .map((w) => w[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </Text>
          </LinearGradient>
          <Text style={styles.name}>{user?.fullName}</Text>
          <Text style={styles.email}>{user?.email}</Text>
          <View style={[styles.tierBadge, user?.tier === 'PRO' && styles.proBadge]}>
            <Text style={[styles.tierText, user?.tier === 'PRO' && styles.proText]}>
              {user?.tier || 'BASIC'}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Location</Text>
            <Text style={styles.rowValue}>
              {[user?.lga, user?.state].filter(Boolean).join(', ') || '—'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Response Rate</Text>
            <Text style={styles.rowValue}>{((user?.responseRate || 1) * 100).toFixed(0)}%</Text>
          </View>
        </View>

        {user?.tier === 'BASIC' && (
          <GradientButton
            label="Upgrade to PRO (₦2,000/mo)"
            variant="gold"
            onPress={handleUpgrade}
            loading={upgrading}
            icon={<Ionicons name="star" size={18} color={Colors.text} />}
            style={{ marginBottom: Spacing.md }}
          />
        )}

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={Colors.error} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: Spacing.md, paddingTop: Spacing.xl },
  header: { alignItems: 'center', marginBottom: Spacing.xl },
  avatar: {
    width: 84, height: 84, borderRadius: 42,
    justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.md,
    ...Elevation.accent,
  },
  avatarInitials: { color: Colors.onAccent, fontSize: FontSize.xl, fontWeight: '800' },
  name: { fontSize: FontSize.xl, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  email: { fontSize: FontSize.sm, color: Colors.textMuted, marginTop: 2 },
  tierBadge: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accentTint,
  },
  proBadge: { backgroundColor: Colors.gold },
  tierText: { color: Colors.accent, fontWeight: '800', fontSize: FontSize.xs, letterSpacing: 0.6 },
  proText: { color: Colors.text },
  section: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.hairline,
    ...Elevation.sm,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: Spacing.md },
  divider: { height: 1, backgroundColor: Colors.hairline },
  rowLabel: { color: Colors.textMuted, fontSize: FontSize.md },
  rowValue: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: Spacing.sm,
  },
  logoutText: { color: Colors.error, fontSize: FontSize.md, fontWeight: '600' },
});
