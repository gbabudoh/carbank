import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Colors, Gradients, Elevation, Spacing, FontSize, BorderRadius,
} from '../../constants/theme';
import Avatar from '../../components/ui/Avatar';
import MenuRow from '../../components/ui/MenuRow';
import ScreenBackground from '../../components/ui/ScreenBackground';
import SellerBadge from '../../components/ui/SellerBadge';
import AvatarSheet from '../../components/profile/AvatarSheet';
import PlanCard from '../../components/profile/PlanCard';
import { useAuthStore } from '../../store/auth';
import { startPaystackPayment } from '../../services/paystack';
import { getPlans } from '../../services/api';
import { CallAlertStatus, getCallAlertStatus, turnOnCallAlerts } from '../../services/callAlerts';
import { Plan, AccountTier } from '../../types/car';

export default function ProfileScreen() {
  const { user, setUser, logout, refreshUser } = useAuthStore();
  const [callAlerts, setCallAlerts] = useState<CallAlertStatus>('unsupported');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [upgrading, setUpgrading] = useState<AccountTier | null>(null);
  const [planError, setPlanError] = useState('');
  const [editingPicture, setEditingPicture] = useState(false);

  useFocusEffect(useCallback(() => {
    refreshUser();
    getCallAlertStatus().then(setCallAlerts).catch(() => {});
  }, [refreshUser]));

  useEffect(() => {
    getPlans().then(setPlans).catch(() => setPlanError('Could not load the plans. Check your connection.'));
  }, []);

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const handleUpgrade = async (tier: AccountTier) => {
    setUpgrading(tier);
    setPlanError('');
    try {
      const payment = await startPaystackPayment(tier);
      router.push({
        pathname: '/payment',
        params: { url: payment.checkoutUrl, reference: payment.reference },
      });
    } catch {
      setPlanError('Could not start the payment. Please try again.');
    } finally {
      setUpgrading(null);
    }
  };

  if (!user) return <ScreenBackground><View /></ScreenBackground>;

  const isDealer = user.tier !== 'BASIC';
  const live = user.activeListings ?? 0;
  const limit = user.maxActiveListings;
  const full = limit != null && live >= limit;
  const basic = plans.find((p) => p.tier === 'BASIC');

  return (
    <ScreenBackground>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={Gradients.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
          <TouchableOpacity
            onPress={() => setEditingPicture(true)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={user.avatarUrl ? 'Change your picture' : 'Add a picture'}
          >
            <View style={styles.ring}>
              <Avatar name={user.fullName} url={user.avatarUrl} size={78} />
            </View>
            <View style={styles.camera}>
              <Ionicons name="camera" size={15} color={Colors.accent} />
            </View>
          </TouchableOpacity>
          <View style={styles.who}>
            <Text style={styles.name} numberOfLines={2}>{user.fullName}</Text>
            <Text style={styles.email} numberOfLines={1}>{user.email}</Text>
            <View style={styles.badge}><SellerBadge tier={user.tier} /></View>
          </View>
        </LinearGradient>

        <View style={styles.stats}>
          <Stat value={limit == null ? `${live}` : `${live} of ${limit}`} label="Cars live" warn={full} />
          <Stat value={`${Math.round((user.responseRate ?? 1) * 100)}%`} label="Reply rate" />
          {!!user.createdAt && (
            <Stat
              value={new Date(user.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
              label="Joined"
            />
          )}
        </View>

        <Text style={styles.heading}>Selling</Text>
        <View style={styles.group}>
          <MenuRow first icon="car-sport" label="My Cars" onPress={() => router.push('/my-cars')} />
          <MenuRow icon="add-circle" label="Sell a car" onPress={() => router.push('/sell')} />
          {isDealer && (
            <MenuRow icon="storefront" label="My dealer page" onPress={() => router.push(`/dealer/${user.id}`)} />
          )}
        </View>

        <Text style={styles.heading}>Account</Text>
        <View style={styles.group}>
          <MenuRow
            first
            icon="image"
            label={isDealer ? 'Picture or logo' : 'Profile picture'}
            value={user.avatarUrl ? 'Change' : 'Add'}
            onPress={() => setEditingPicture(true)}
          />
          <MenuRow icon="location" label="Location" value={[user.lga, user.state].filter(Boolean).join(', ')} />
          {!!user.phone && <MenuRow icon="call" label="Phone" value={user.phone} />}
          {callAlerts !== 'unsupported' && (
            <MenuRow
              icon="notifications"
              label="Call alerts"
              value={callAlerts === 'on' ? 'On' : 'Turn on'}
              warn={callAlerts === 'off'}
              onPress={callAlerts === 'on'
                ? undefined
                : () => { turnOnCallAlerts().then(setCallAlerts).catch(() => {}); }}
            />
          )}
        </View>

        <Text style={styles.heading}>{isDealer ? 'Your plan' : 'Become a dealer'}</Text>
        {!isDealer && basic && (
          <Text style={styles.intro}>
            You pay ₦{basic.priceNaira.toLocaleString()} for each car now. With a monthly plan you can list more
            cars, get your own dealer page and show higher in the feed.
          </Text>
        )}
        {!!planError && <Text style={styles.error} accessibilityLiveRegion="polite">{planError}</Text>}
        {plans.length === 0 && !planError && (
          <ActivityIndicator color={Colors.accent} style={{ marginVertical: Spacing.lg }} />
        )}
        {plans.filter((p) => p.billing === 'monthly').map((plan) => (
          <PlanCard
            key={plan.tier}
            plan={plan}
            current={plan.tier === user.tier}
            endsAt={user.proExpiresAt}
            busy={upgrading === plan.tier}
            disabled={upgrading !== null}
            onChoose={() => handleUpgrade(plan.tier)}
          />
        ))}

        <TouchableOpacity style={styles.logout} onPress={handleLogout} activeOpacity={0.8} accessibilityRole="button">
          <Ionicons name="log-out-outline" size={20} color={Colors.error} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>

      <AvatarSheet
        user={user}
        visible={editingPicture}
        onClose={() => setEditingPicture(false)}
        onChanged={(avatarUrl) => setUser({ ...user, avatarUrl })}
      />
    </ScreenBackground>
  );
}

function Stat({ value, label, warn = false }: { value: string; label: string; warn?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, warn && styles.statWarn]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.md, paddingTop: Spacing.md, paddingBottom: Spacing.xl },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md + 4,
    borderRadius: BorderRadius.xxl,
    ...Elevation.md,
  },
  ring: { borderRadius: 42, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
  camera: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    ...Elevation.sm,
  },
  who: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: Colors.onAccent, fontSize: FontSize.xl, fontWeight: '800', letterSpacing: -0.4 },
  email: { color: 'rgba(255,255,255,0.82)', fontSize: FontSize.sm },
  badge: { flexDirection: 'row', marginTop: 5 },

  stats: { flexDirection: 'row', gap: 10, marginTop: 12 },
  stat: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 14,
    paddingHorizontal: 6,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.surface,
    ...Elevation.sm,
  },
  statValue: { color: Colors.text, fontSize: 16, fontWeight: '800' },
  statWarn: { color: Colors.error },
  statLabel: { color: Colors.textMuted, fontSize: FontSize.xs, fontWeight: '600' },

  heading: { color: Colors.text, fontSize: FontSize.md, fontWeight: '800', marginTop: Spacing.lg, marginBottom: 10 },
  group: {
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.xl,
    backgroundColor: Colors.surface,
    ...Elevation.sm,
  },
  intro: { color: Colors.textMuted, fontSize: FontSize.sm, lineHeight: 19, marginBottom: 12 },
  error: { color: Colors.error, fontSize: FontSize.sm, fontWeight: '600', marginBottom: 12 },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    minHeight: 50,
    marginTop: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.errorTint,
  },
  logoutText: { color: Colors.error, fontSize: FontSize.md, fontWeight: '700' },
});
