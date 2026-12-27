import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Spacing } from '../../constants/theme';
import { NIGERIAN_STATES, lgasFor } from '../../constants/nigeria';
import BottomSheet from '../ui/BottomSheet';
import Chip from '../ui/Chip';
import GradientButton from '../ui/GradientButton';
import SelectField from '../ui/SelectField';

export interface Filters {
  state: string;
  lga: string;
  /** Position in PRICES. */
  price: number | null;
  minYear: number | null;
  dutyPaid: boolean;
}

export const NO_FILTERS: Filters = { state: '', lga: '', price: null, minYear: null, dutyPaid: false };

export const PRICES: { label: string; min?: number; max?: number }[] = [
  { label: 'Under ₦3M', max: 3_000_000 },
  { label: '₦3M to ₦5M', min: 3_000_000, max: 5_000_000 },
  { label: '₦5M to ₦10M', min: 5_000_000, max: 10_000_000 },
  { label: '₦10M to ₦20M', min: 10_000_000, max: 20_000_000 },
  { label: 'Over ₦20M', min: 20_000_000 },
];
const YEARS = [2010, 2015, 2018, 2020, 2022];
const ANY_STATE = 'All states';
const ANY_LGA = 'All areas';

interface Props {
  visible: boolean;
  filters: Filters;
  onChange: (change: Partial<Filters>) => void;
  onClose: () => void;
  onShow: () => void;
  /** Cars found with these filters, or null when not known yet. */
  total: number | null;
}

/** Once results are showing, choices apply at once and the button counts the cars left. */
export default function SearchFilters({ visible, filters, onChange, onClose, onShow, total }: Props) {
  const { state, lga, price, minYear, dutyPaid } = filters;

  return (
    <BottomSheet
      visible={visible}
      title="Filters"
      onClose={onClose}
      footer={
        <View style={styles.footer}>
          <TouchableOpacity style={styles.clear} onPress={() => onChange(NO_FILTERS)} accessibilityRole="button">
            <Text style={styles.clearText}>Clear all</Text>
          </TouchableOpacity>
          <GradientButton
            label={total === null ? 'Show cars' : `Show ${total} ${total === 1 ? 'car' : 'cars'}`}
            onPress={onShow}
            size="md"
            style={styles.show}
          />
        </View>
      }
    >
      <SelectField
        label="State"
        value={state || ANY_STATE}
        options={[ANY_STATE, ...NIGERIAN_STATES]}
        onChange={(v) => onChange({ state: v === ANY_STATE ? '' : v, lga: '' })}
      />
      <View style={styles.gap} />
      <SelectField
        label="Local Government"
        value={state ? lga || ANY_LGA : ''}
        options={[ANY_LGA, ...lgasFor(state)]}
        onChange={(v) => onChange({ lga: v === ANY_LGA ? '' : v })}
        disabled={!state}
        disabledHint="Choose a state first"
      />

      <Text style={styles.label}>Price</Text>
      <View style={styles.chips}>
        {PRICES.map((p, i) => (
          <Chip
            key={p.label}
            label={p.label}
            selected={price === i}
            onPress={() => onChange({ price: price === i ? null : i })}
          />
        ))}
      </View>

      <Text style={styles.label}>Year</Text>
      <View style={styles.chips}>
        {YEARS.map((y) => (
          <Chip
            key={y}
            label={`${y} or newer`}
            selected={minYear === y}
            onPress={() => onChange({ minYear: minYear === y ? null : y })}
          />
        ))}
      </View>

      <TouchableOpacity
        style={styles.duty}
        onPress={() => onChange({ dutyPaid: !dutyPaid })}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: dutyPaid }}
      >
        <Ionicons
          name={dutyPaid ? 'checkbox' : 'square-outline'}
          size={24}
          color={dutyPaid ? Colors.accent : Colors.textDim}
        />
        <Text style={styles.dutyText}>Customs duty paid only</Text>
      </TouchableOpacity>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  gap: { height: Spacing.md },
  label: { color: Colors.textMuted, fontSize: FontSize.sm, marginTop: Spacing.lg, marginBottom: Spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  duty: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginVertical: Spacing.md },
  dutyText: { color: Colors.text, fontSize: FontSize.md, fontWeight: '600' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  clear: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.sm },
  clearText: { color: Colors.accent, fontSize: FontSize.md, fontWeight: '700' },
  show: { flex: 1 },
});
