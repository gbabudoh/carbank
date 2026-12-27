import { TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing } from '../../constants/theme';

/**
 * Goes to the previous screen, or to `fallback` when there is none — the
 * normal case on web after a refresh, or when opened from a shared link.
 */
export function goBack(fallback: string = '/(tabs)') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback as never);
}

interface Props {
  fallback?: string;
  /** Replaces the default action, e.g. to step back within a form. */
  onPress?: () => void;
  color?: string;
  label?: string;
}

/** The app's one back button. Always rendered, unlike the native one. */
export default function HeaderBack({
  fallback,
  onPress,
  color = Colors.onAccent,
  label = 'Go back',
}: Props) {
  return (
    <TouchableOpacity
      onPress={onPress ?? (() => goBack(fallback))}
      hitSlop={8}
      style={styles.btn}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name="arrow-back" size={24} color={color} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.xs,
  },
});
