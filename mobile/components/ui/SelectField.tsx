import { useMemo, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Modal, FlatList, StyleSheet, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Colors, Elevation, Spacing, FontSize, BorderRadius,
} from '../../constants/theme';

interface Props {
  label: string;
  value: string;
  options: string[];
  placeholder?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  disabledHint?: string;
  /** Lets the user commit text that is not in `options`. */
  allowCustom?: boolean;
}

export default function SelectField({
  label,
  value,
  options,
  placeholder = 'Select',
  onChange,
  disabled = false,
  disabledHint,
  allowCustom = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const insets = useSafeAreaInsets();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [query, options]);

  const trimmed = query.trim();
  const canUseCustom =
    allowCustom &&
    trimmed.length > 0 &&
    !options.some((o) => o.toLowerCase() === trimmed.toLowerCase());

  const commit = (v: string) => {
    onChange(v);
    setQuery('');
    setOpen(false);
  };

  return (
    <View>
      <Text style={styles.label}>{label}</Text>

      <TouchableOpacity
        style={[styles.field, disabled && styles.fieldDisabled]}
        activeOpacity={0.75}
        disabled={disabled}
        onPress={() => setOpen(true)}
      >
        <Text style={[styles.fieldText, !value && styles.fieldPlaceholder]} numberOfLines={1}>
          {value || (disabled && disabledHint ? disabledHint : placeholder)}
        </Text>
        <Ionicons
          name="chevron-down"
          size={18}
          color={disabled ? Colors.textDim : Colors.textMuted}
        />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setOpen(false)}
          />

          <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.md }]}>
            <View style={styles.grabber} />

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{label}</Text>
              <TouchableOpacity onPress={() => setOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchRow}>
              <Ionicons name="search" size={17} color={Colors.textDim} />
              <TextInput
                style={[styles.searchInput, noOutline]}
                placeholder={allowCustom ? 'Search or type your own' : 'Search'}
                placeholderTextColor={Colors.textDim}
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
                autoFocus={Platform.OS === 'web'}
                returnKeyType={allowCustom ? 'done' : 'search'}
                onSubmitEditing={() => canUseCustom && commit(trimmed)}
              />
              {query.length > 0 && (
                <TouchableOpacity onPress={() => setQuery('')} hitSlop={10}>
                  <Ionicons name="close-circle" size={17} color={Colors.textDim} />
                </TouchableOpacity>
              )}
            </View>

            {canUseCustom && (
              <TouchableOpacity style={styles.customRow} onPress={() => commit(trimmed)}>
                <Ionicons name="add-circle" size={18} color={Colors.accent} />
                <Text style={styles.customText}>
                  Use “{trimmed}”
                </Text>
              </TouchableOpacity>
            )}

            <FlatList
              data={filtered}
              keyExtractor={(item) => item}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
              ListEmptyComponent={
                !canUseCustom ? (
                  <Text style={styles.empty}>No matches</Text>
                ) : null
              }
              renderItem={({ item }) => {
                const selected = item === value;
                return (
                  <TouchableOpacity
                    style={[styles.row, selected && styles.rowSelected]}
                    onPress={() => commit(item)}
                  >
                    <Text style={[styles.rowText, selected && styles.rowTextSelected]}>
                      {item}
                    </Text>
                    {selected && (
                      <Ionicons name="checkmark" size={18} color={Colors.accent} />
                    )}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

// The search bar around the field already frames it
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  label: { color: Colors.textMuted, fontSize: FontSize.sm, marginBottom: Spacing.xs },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 14,
  },
  fieldDisabled: { backgroundColor: Colors.surfaceLight, borderColor: Colors.border },
  fieldText: { flex: 1, color: Colors.text, fontSize: FontSize.md, marginRight: Spacing.sm },
  fieldPlaceholder: { color: Colors.textDim },

  backdrop: { flex: 1, backgroundColor: Colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '82%',
    backgroundColor: Colors.surface,
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    ...Elevation.lg,
  },
  grabber: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderStrong,
    marginBottom: Spacing.sm,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  sheetTitle: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '700' },

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 11 : 4,
    marginBottom: Spacing.sm,
  },
  searchInput: { flex: 1, color: Colors.text, fontSize: FontSize.md, paddingVertical: 8 },

  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: 13,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accentTint,
    marginBottom: Spacing.xs,
  },
  customText: { color: Colors.accent, fontSize: FontSize.md, fontWeight: '700' },

  list: { flexGrow: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  rowSelected: { backgroundColor: Colors.accentTint },
  rowText: { color: Colors.text, fontSize: FontSize.md },
  rowTextSelected: { color: Colors.accent, fontWeight: '700' },
  empty: {
    color: Colors.textDim,
    fontSize: FontSize.md,
    textAlign: 'center',
    paddingVertical: Spacing.xl,
  },
});
