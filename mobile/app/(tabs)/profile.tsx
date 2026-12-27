import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Alert, ScrollView, ActivityIndicator,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Colors, Gradients, Elevation, Spacing, FontSize, BorderRadius,
} from '../../constants/theme';
import ScreenBackground from '../../components/ui/ScreenBackground';
import GradientButton from '../../components/ui/GradientButton';
import { useAuthStore } from '../../store/auth';
import { startPaystackPayment } from '../../services/paystack';
import { getPlans } from '../../services/api';
import { CallAlertStatus, getCallAlertStatus, turnOnCallAlerts } from '../../services/callAlerts';
import { Plan, AccountTier } from '../../types/car';

export default function ProfileScreen() {
  const { user, logout, refreshUser } = useAuthStore();
  const [callAlerts, setCallAlerts] = useState<CallAlertStatus>('unsupported');
  useFocusEffect(useCallback(() => {
    refreshUser();
    getCallAlertStatus().then(setCallAlerts).catch(() => {});
  }, [refreshUser]));
  const [plans, setPlans] = useState<Plan[]>([]);
  const [upgrading, setUpgrading] = useState<AccountTier | null>(null);

  useEffect(() => {
    getPlans().then(setPlans).catch(() => {});
  }, []);

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const handleUpgrade = async (tier: AccountTier) => {
    setUpgrading(tier);
    try {
      const payment = await startPaystackPayment(tier);
      router.push({
        pathname: '/payment',
        params: { url: payment.checkoutUrl, reference: payment.reference },
      });
    } catch {
      Alert.alert('Error', 'Could not start upgrade payment');
    } finally {
      setUpgrading(null);
    }
  };

  const currentTier = user?.tier ?? 'BASIC';
  const currentPlan = plans.find((p) => p.tier === currentTier);
  const paidPlans = plans.filter((p) => p.billing === 'monthly');

  return (
    <ScreenBackground>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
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
          <View style={[styles.tierBadge, currentTier !== 'BASIC' && styles.paidBadge]}>
            <Text style={[styles.tierText, currentTier !== 'BASIC' && styles.paidText]}>
              {(currentPlan?.label ?? currentTier).toUpperCase()}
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
          {user?.maxActiveListings != null && (
            <>
              <View style={styles.divider} />
              <View style={styles.row}>
                <Text style={styles.rowLabel}>Active Listings</Text>
                <Text
                  style={[
                    styles.rowValue,
                    (user.activeListings ?? 0) >= user.maxActiveListings && styles.rowValueFull,
                  ]}
                >
                  {user.activeListings ?? 0} of {user.maxActiveListings}
                </Text>
              </View>
            </>
          )}
          {callAlerts !== 'unsupported' && (
            <>
              <View style={styles.divider} />
              <TouchableOpacity
                style={styles.row}
                disabled={callAlerts === 'on'}
                onPress={() => turnOnCallAlerts().then(setCallAlerts).catch(() => {})}
                accessibilityRole="button"
              >
                <Text style={styles.rowLabel}>Call Alerts</Text>
                <Text style={[styles.rowValue, callAlerts === 'off' && styles.rowValueFull]}>
                  {callAlerts === 'on' ? 'On' : 'Off, tap to turn on'}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <GradientButton
          label="My Cars"
          icon={<Ionicons name="car-sport" size={20} color={Colors.onAccent} />}
          onPress={() => router.push('/my-cars')}
          style={{ marginTop: Spacing.md }}
        />

        <Text style={styles.sectionHeading}>Dealer plans</Text>
        {plans.length === 0 ? (
          <ActivityIndicator color={Colors.accent} style={{ marginVertical: Spacing.lg }} />
        ) : (
          paidPlans.map((plan) => {
            const isCurrent = plan.tier === currentTier;
            const busy = upgrading === plan.tier;
            return (
              <TouchableOpacity
                key={plan.tier}
                style={[styles.planCard, isCurrent && styles.planCardCurrent]}
                activeOpacity={0.85}
                disabled={isCurrent || busy}
                onPress={() => handleUpgrade(plan.tier)}
              >
                <View style={styles.planTop}>
                  <Text style={styles.planLabel}>{plan.label}</Text>
                  {isCurrent ? (
                    <View style={styles.currentChip}>
                      <Text style={styles.currentChipText}>CURRENT</Text>
                    </View>
                  ) : (
                    <Text style={styles.planPrice}>
                      ₦{plan.priceNaira.toLocaleString()}
                      <Text style={styles.planPer}>/mo</Text>
                    </Text>
                  )}
                </View>
                <Text style={styles.planMeta}>
                  {plan.maxActiveListings === null
                    ? 'Unlimited active listings'
                    : `Up to ${plan.maxActiveListings} active listings`}
                  {' · '}
                  {plan.listingDays}-day listings
                </Text>
                {busy && (
                  <ActivityIndicator
                    color={Colors.accent}
                    style={{ marginTop: Spacing.sm }}
                  />
                )}
              </TouchableOpacity>
            );
          })
        )}

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={Colors.error} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.md, paddingTop: Spacing.xl, paddingBottom: Spacing.xxl },
  header: { alignItems: 'center', marginBottom: Spacing.xl },
  sectionHeading: {
    color: Colors.textDim,
    fontSize: FontSize.xs,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: Spacing.sm,
  },
  planCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    ...Elevation.sm,
  },
  planCardCurrent: { borderColor: Colors.accent, backgroundColor: Colors.accentTint },
  planTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planLabel: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700' },
  planPrice: { color: Colors.accent, fontSize: FontSize.lg, fontWeight: '800' },
  planPer: { color: Colors.textMuted, fontSize: FontSize.sm, fontWeight: '600' },
  planMeta: { color: Colors.textMuted, fontSize: FontSize.sm, marginTop: 4 },
  currentChip: {
    backgroundColor: Colors.accent,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  currentChipText: { color: Colors.onAccent, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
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
  paidBadge: { backgroundColor: Colors.gold },
  tierText: { color: Colors.accent, fontWeight: '800', fontSize: FontSize.xs, letterSpacing: 0.6 },
  paidText: { color: Colors.text },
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
  rowValueFull: { color: Colors.error },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: Spacing.sm,
  },
  logoutText: { color: Colors.error, fontSize: FontSize.md, fontWeight: '600' },
});
