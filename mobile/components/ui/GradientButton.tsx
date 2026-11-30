import { ReactNode } from 'react';
import {
  Text, TouchableOpacity, StyleSheet, ActivityIndicator, View, ViewStyle, StyleProp,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Colors, Gradients, Elevation, Spacing, FontSize, BorderRadius,
} from '../../constants/theme';

interface Props {
  label: string;
  onPress: () => void;
  variant?: 'accent' | 'gold' | 'outline';
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  size?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
}

export default function GradientButton({
  label,
  onPress,
  variant = 'accent',
  loading = false,
  disabled = false,
  icon,
  size = 'lg',
  style,
}: Props) {
  const inactive = disabled || loading;
  const padV = size === 'lg' ? 16 : 12;

  // Outline has no gradient fill — it reads as a secondary action.
  if (variant === 'outline') {
    return (
      <TouchableOpacity
        onPress={onPress}
        disabled={inactive}
        activeOpacity={0.85}
        style={[styles.outline, { paddingVertical: padV }, inactive && styles.dim, style]}
      >
        <View style={styles.row}>
          {icon}
          <Text style={[styles.label, styles.outlineLabel]}>{label}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  const isGold = variant === 'gold';

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={inactive}
      activeOpacity={0.9}
      style={[isGold ? Elevation.md : Elevation.accent, styles.wrap, inactive && styles.dim, style]}
    >
      <LinearGradient
        colors={isGold ? Gradients.gold : Gradients.accent}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.fill, { paddingVertical: padV }]}
      >
        {loading ? (
          <ActivityIndicator color={isGold ? Colors.text : Colors.onAccent} />
        ) : (
          <View style={styles.row}>
            {icon}
            <Text style={[styles.label, isGold ? styles.goldLabel : styles.accentLabel]}>
              {label}
            </Text>
          </View>
        )}
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: BorderRadius.md, overflow: 'hidden' },
  fill: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  label: { fontSize: FontSize.md, fontWeight: '700' },
  accentLabel: { color: Colors.onAccent },
  goldLabel: { color: Colors.text },
  outline: {
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    ...Elevation.sm,
  },
  outlineLabel: { color: Colors.text },
  dim: { opacity: 0.55 },
});
