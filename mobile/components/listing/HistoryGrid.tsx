import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, BorderRadius } from '../../constants/theme';

interface Props {
  year: number;
  mileageKm: number;
  previousOwners: number;
  state: string;
  vinVerified: boolean;
}

export default function HistoryGrid({ year, mileageKm, previousOwners, state, vinVerified }: Props) {
  return (
    <View style={styles.grid}>
      <View style={styles.cell}>
        <Text style={styles.label}>Year</Text>
        <Text style={styles.value}>{year}</Text>
      </View>
      <View style={styles.cell}>
        <Text style={styles.label}>Mileage</Text>
        <Text style={styles.value}>{mileageKm.toLocaleString()} km</Text>
      </View>
      <View style={styles.cell}>
        <Text style={styles.label}>Owners</Text>
        <Text style={styles.value}>{previousOwners === 1 ? '1st Owner' : `${previousOwners}`}</Text>
      </View>
      <View style={styles.cell}>
        <Text style={styles.label}>Location</Text>
        <Text style={styles.value}>{state}</Text>
      </View>
      {vinVerified && (
        <View style={[styles.cell, styles.vinCell]}>
          <Ionicons name="checkmark-circle" size={18} color={Colors.accent} />
          <Text style={[styles.value, { color: Colors.accent }]}>VIN Verified</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: '50%',
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    borderWidth: 0.5,
    borderColor: Colors.border,
  },
  label: { color: Colors.textMuted, fontSize: FontSize.xs },
  value: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700', marginTop: 2 },
  vinCell: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
});
