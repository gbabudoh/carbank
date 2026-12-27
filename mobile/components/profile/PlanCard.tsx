import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Elevation, FontSize, Spacing } from '../../constants/theme';
import { Plan } from '../../types/car';

interface Props {
  plan: Plan;
  current: boolean;
  /** When the current plan runs out. */
  endsAt?: string;
  busy: boolean;
  disabled: boolean;
  onChoose: () => void;
}

export default function PlanCard({ plan, current, endsAt, busy, disabled, onChoose }: Props) {
  const facts = [
    plan.maxActiveListings === null ? 'Unlimited cars live' : `Up to ${plan.maxActiveListings} cars live`,
    `Each car stays up for ${plan.listingDays} days`,
  ];

  return (
    <View style={[styles.card, current && styles.current]}>
      <View style={styles.top}>
        <Text style={styles.name}>{plan.label}</Text>
        <Text style={styles.price}>
          ₦{plan.priceNaira.toLocaleString()}
          <Text style={styles.per}>/month</Text>
        </Text>
      </View>
      {facts.map((f) => (
        <View key={f} style={styles.fact}>
          <Ionicons name="checkmark-circle" size={16} color={Colors.accent} />
          <Text style={styles.factText}>{f}</Text>
        </View>
      ))}
      {current ? (
        <Text style={styles.active}>
          Your plan{endsAt ? `, until ${new Date(endsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}
        </Text>
      ) : (
        <TouchableOpacity
          style={[styles.choose, disabled && styles.dim]}
          onPress={onChoose}
          disabled={disabled}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Choose ${plan.label}`}
        >
          {busy
            ? <ActivityIndicator size="small" color={Colors.accent} />
            : <Text style={styles.chooseText}>Choose {plan.label}</Text>}
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 6,
    padding: Spacing.md,
    marginBottom: 12,
    borderRadius: BorderRadius.xl,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: Colors.surface,
    ...Elevation.sm,
  },
  current: { borderColor: Colors.accent },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 2 },
  name: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '800' },
  price: { color: Colors.accent, fontSize: FontSize.lg, fontWeight: '800' },
  per: { color: Colors.textMuted, fontSize: FontSize.sm, fontWeight: '600' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  factText: { color: Colors.textMuted, fontSize: FontSize.sm },
  active: { color: Colors.accent, fontSize: FontSize.sm, fontWeight: '700', marginTop: 6 },
  choose: {
    minHeight: 44,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accentTint,
  },
  chooseText: { color: Colors.accent, fontSize: FontSize.md, fontWeight: '700' },
  dim: { opacity: 0.6 },
});
