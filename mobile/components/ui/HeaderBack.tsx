import { TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing } from '../../constants/theme';

/**
 * The native stack hides its own back button when the history stack is
 * empty — which is the normal case on web after a page load or refresh,
 * leaving the screen with no way out. This always renders, falling back
 * to the feed when there is nothing to pop.
 */
export default function HeaderBack({ fallback = '/(tabs)' }: { fallback?: string }) {
  return (
    <TouchableOpacity
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      style={styles.btn}
      accessibilityRole="button"
      accessibilityLabel="Go back"
    >
      <Ionicons name="chevron-back" size={26} color={Colors.accent} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: { paddingRight: Spacing.sm, paddingVertical: Spacing.xs },
});
