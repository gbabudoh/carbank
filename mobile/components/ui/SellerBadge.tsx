import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, BorderRadius } from '../../constants/theme';
import { AccountTier } from '../../types/car';

/** Any active monthly plan makes a seller a dealer; BASIC is an individual. */
export default function SellerBadge({ tier }: { tier: AccountTier }) {
  const dealer = tier !== 'BASIC';
  const color = dealer ? Colors.text : Colors.textMuted;

  return (
    <View style={[styles.badge, dealer ? styles.dealer : styles.individual]}>
      <Ionicons name={dealer ? 'storefront' : 'person'} size={12} color={color} />
      <Text style={[styles.label, { color }]}>{dealer ? 'Dealer' : 'Individual'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  dealer: { backgroundColor: Colors.gold, borderColor: Colors.gold },
  individual: { backgroundColor: Colors.surfaceLight, borderColor: Colors.borderStrong },
  label: { fontSize: FontSize.xs, fontWeight: '700' },
});
