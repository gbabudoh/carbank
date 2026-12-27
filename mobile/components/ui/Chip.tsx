import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, FontSize } from '../../constants/theme';

interface Props {
  label: string;
  onPress: () => void;
  selected?: boolean;
  /** Pressing takes this filter away, shown with a cross. */
  removable?: boolean;
}

export default function Chip({ label, onPress, selected = false, removable = false }: Props) {
  return (
    <TouchableOpacity
      style={[styles.chip, selected && styles.selected, removable && styles.removable]}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={removable ? `Remove ${label}` : label}
    >
      <Text style={[styles.label, selected && styles.selectedLabel, removable && styles.removableLabel]}>
        {label}
      </Text>
      {removable && <Ionicons name="close" size={14} color={Colors.accent} />}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  selected: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  removable: { backgroundColor: Colors.accentTint, borderColor: 'transparent', minHeight: 32, paddingHorizontal: 12 },
  label: { color: Colors.textMuted, fontSize: FontSize.sm, fontWeight: '600' },
  selectedLabel: { color: Colors.onAccent },
  removableLabel: { color: Colors.accent },
});
