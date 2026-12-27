import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Spacing } from '../../constants/theme';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  /** Draws attention to the value, for something that needs doing. */
  warn?: boolean;
  onPress?: () => void;
  /** The first row in a group has no line above it. */
  first?: boolean;
}

/** One line in a settings group. Without onPress it only shows information. */
export default function MenuRow({ icon, label, value, warn = false, onPress, first = false }: Props) {
  return (
    <TouchableOpacity
      style={[styles.row, !first && styles.line]}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.7}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={value ? `${label}, ${value}` : label}
    >
      <View style={styles.icon}>
        <Ionicons name={icon} size={18} color={Colors.accent} />
      </View>
      <Text style={styles.label}>{label}</Text>
      {!!value && <Text style={[styles.value, warn && styles.warn]} numberOfLines={1}>{value}</Text>}
      {onPress && <Ionicons name="chevron-forward" size={18} color={Colors.textDim} />}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 },
  line: { borderTopWidth: 1, borderTopColor: Colors.hairline },
  icon: {
    width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.accentTint,
  },
  label: { color: Colors.text, fontSize: FontSize.md, fontWeight: '600', marginRight: 'auto' },
  value: { flexShrink: 1, color: Colors.textMuted, fontSize: FontSize.sm, marginLeft: Spacing.sm },
  warn: { color: Colors.goldText, fontWeight: '700' },
});
