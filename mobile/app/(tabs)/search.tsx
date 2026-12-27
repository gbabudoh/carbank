import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { Colors, Elevation, Spacing, FontSize, BorderRadius, FocusRing } from '../../constants/theme';
import ScreenBackground from '../../components/ui/ScreenBackground';
import SellerBadge from '../../components/ui/SellerBadge';
import GradientButton from '../../components/ui/GradientButton';
import { searchListings } from '../../services/api';
import { CarListing, CONDITION_LABELS } from '../../types/car';
import { NIGERIAN_STATES, lgasFor, formatLocation, formatPrice } from '../../constants/nigeria';
import SelectField from '../../components/ui/SelectField';

const CONDITIONS = ['FOREIGN_USED', 'NIGERIAN_USED', 'BRAND_NEW'] as const;

export default function SearchScreen() {
  const [state, setState] = useState('');
  const [lga, setLga] = useState('');
  const [make, setMake] = useState('');
  const [condition, setCondition] = useState('');
  const [results, setResults] = useState<CarListing[]>([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (state) params.state = state;
      if (lga) params.lga = lga;
      if (make) params.make = make;
      if (condition) params.condition = condition;
      const data = await searchListings(params);
      setResults(data);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <Text style={styles.heading}>Find Your Car</Text>

      <TextInput
        style={styles.input}
        placeholder="Make (e.g. Toyota, Honda)"
        placeholderTextColor={Colors.textDim}
        value={make}
        onChangeText={setMake}
      />

      <Text style={styles.label}>Condition</Text>
      <View style={styles.chipRow}>
        {CONDITIONS.map((c) => (
          <TouchableOpacity
            key={c}
            style={[styles.chip, condition === c && styles.chipActive]}
            onPress={() => setCondition(condition === c ? '' : c)}
          >
            <Text style={[styles.chipText, condition === c && styles.chipTextActive]}>
              {CONDITION_LABELS[c]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.selectGap}>
        <SelectField
          label="State"
          value={state}
          options={NIGERIAN_STATES}
          placeholder="Any state"
          onChange={(v) => {
            setState(v);
            setLga('');
          }}
        />
      </View>

      <View style={styles.selectGap}>
        <SelectField
          label="Local Government"
          value={lga}
          options={lgasFor(state)}
          placeholder="Any LGA"
          onChange={setLga}
          disabled={!state}
          disabledHint="Choose a state first"
        />
      </View>

        <GradientButton
          label="Search"
          onPress={handleSearch}
          loading={loading}
          style={{ marginTop: Spacing.md }}
        />

        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          style={styles.results}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.resultCard}
              activeOpacity={0.85}
              onPress={() => router.push(`/listing/${item.id}`)}
            >
              <View style={styles.resultLeft}>
                <Text style={styles.resultTitle}>{item.year} {item.make} {item.model}</Text>
                <Text style={styles.resultMeta}>
                  {formatLocation(item.state, item.lga, item.area, { short: true })} ·{' '}
                  {item.mileageKm.toLocaleString()} km
                </Text>
                <View style={styles.resultTags}>
                  <View style={styles.resultTag}>
                    <Text style={styles.resultTagText}>{CONDITION_LABELS[item.condition]}</Text>
                  </View>
                  <SellerBadge tier={item.seller.tier} />
                </View>
                <Text style={styles.resultSeller} numberOfLines={1}>{item.seller.fullName}</Text>
              </View>
              <Text style={styles.resultPrice}>{formatPrice(item.priceNaira)}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: Spacing.md, paddingTop: Spacing.md },
  heading: { fontSize: FontSize.xl, fontWeight: '800', color: Colors.text, marginBottom: Spacing.md, letterSpacing: -0.4 },
  results: { marginTop: Spacing.md },
  resultLeft: { flex: 1, marginRight: Spacing.sm },
  resultTags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 },
  resultTag: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.accentTint,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  resultTagText: { color: Colors.accent, fontSize: FontSize.xs, fontWeight: '700' },
  label: { color: Colors.textMuted, fontSize: FontSize.sm, marginBottom: Spacing.xs, marginTop: Spacing.sm },
  input: {
    ...FocusRing,
    backgroundColor: Colors.surface,
    color: Colors.text,
    fontSize: FontSize.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipRow: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: Spacing.xs,
  },
  chipActive: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  chipText: { color: Colors.textMuted, fontSize: FontSize.sm },
  chipTextActive: { color: Colors.onAccent, fontWeight: '700' },
  selectGap: { marginBottom: Spacing.md },
  resultCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    ...Elevation.sm,
  },
  resultTitle: { color: Colors.text, fontSize: FontSize.md, fontWeight: '700' },
  resultMeta: { color: Colors.textMuted, fontSize: FontSize.sm, marginTop: 2 },
  resultSeller: { color: Colors.text, fontSize: FontSize.sm, fontWeight: '600', marginTop: 6 },
  resultPrice: { color: Colors.accent, fontSize: FontSize.lg, fontWeight: '800' },
});
