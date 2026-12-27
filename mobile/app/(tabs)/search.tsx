import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, FlatList, Keyboard, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Elevation, FontSize, Spacing } from '../../constants/theme';
import BottomSheet from '../../components/ui/BottomSheet';
import Chip from '../../components/ui/Chip';
import GradientButton from '../../components/ui/GradientButton';
import ScreenBackground from '../../components/ui/ScreenBackground';
import ResultCard from '../../components/listing/ResultCard';
import SearchFilters, { Filters, NO_FILTERS, PRICES } from '../../components/listing/SearchFilters';
import { usePagedList } from '../../components/listing/usePagedList';
import { SearchSort, searchListings } from '../../services/api';
import { CONDITION_LABELS, CarCondition } from '../../types/car';

const CONDITIONS = Object.keys(CONDITION_LABELS) as CarCondition[];
const SORTS: Record<SearchSort, string> = {
  newest: 'Newest first',
  cheapest: 'Lowest price',
  dearest: 'Highest price',
  mileage: 'Lowest mileage',
};

export default function SearchScreen() {
  const [text, setText] = useState('');
  /** The text last searched for, or null until the buyer presses search. */
  const [query, setQuery] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [condition, setCondition] = useState<CarCondition | null>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<SearchSort>('newest');
  const [sheet, setSheet] = useState<'filters' | 'sort' | null>(null);

  const load = useCallback((page: number) => {
    const price = filters.price === null ? undefined : PRICES[filters.price];
    return searchListings({
      q: query || undefined,
      condition: condition ?? undefined,
      state: filters.state || undefined,
      lga: filters.lga || undefined,
      minPrice: price?.min,
      maxPrice: price?.max,
      minYear: filters.minYear ?? undefined,
      dutyPaid: filters.dutyPaid ? 'true' : undefined,
      sort,
      page,
    });
  }, [query, condition, filters, sort]);
  const { items, total, loading, error, reload, loadMore, reset } = usePagedList(load);

  const searched = query !== null;

  // Once results are showing, changing a filter or the order updates them
  useEffect(() => {
    if (searched) reload();
    else reset();
  }, [searched, reload, reset]);

  const search = () => {
    Keyboard.dismiss();
    setQuery(text.trim());
  };
  const startOver = () => {
    setText('');
    setQuery(null);
  };

  const change = (part: Partial<Filters>) => setFilters((f) => ({ ...f, ...part }));
  const showAll = () => {
    setText('');
    setQuery('');
    setCondition(null);
    setFilters(NO_FILTERS);
  };

  const active: { label: string; remove: () => void }[] = [];
  if (filters.state) active.push({ label: filters.state, remove: () => change({ state: '', lga: '' }) });
  if (filters.lga) active.push({ label: filters.lga, remove: () => change({ lga: '' }) });
  if (filters.price !== null) active.push({ label: PRICES[filters.price].label, remove: () => change({ price: null }) });
  if (filters.minYear) active.push({ label: `${filters.minYear} or newer`, remove: () => change({ minYear: null }) });
  if (filters.dutyPaid) active.push({ label: 'Duty paid', remove: () => change({ dutyPaid: false }) });

  const narrowed = active.length > 0 || !!condition || !!query;

  return (
    <ScreenBackground>
      <View style={styles.top}>
        <View style={styles.searchRow}>
          <View style={[styles.searchBar, typing && styles.searchBarActive]}>
            <TextInput
              style={[styles.searchInput, noOutline]}
              placeholder="Make, model, year or area"
              placeholderTextColor={Colors.textDim}
              value={text}
              onChangeText={setText}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              onSubmitEditing={search}
              returnKeyType="search"
              autoCorrect={false}
              maxLength={80}
              accessibilityLabel="Search cars"
            />
            {(text.length > 0 || searched) && (
              <TouchableOpacity
                onPress={startOver}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={19} color={Colors.textDim} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.searchBtn}
              onPress={search}
              accessibilityRole="button"
              accessibilityLabel="Search"
            >
              <Ionicons name="search" size={19} color={Colors.onAccent} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={[styles.filterBtn, active.length > 0 && styles.filterBtnOn]}
            onPress={() => setSheet('filters')}
            accessibilityRole="button"
            accessibilityLabel={active.length ? `Filters, ${active.length} on` : 'Filters'}
          >
            <Ionicons name="options-outline" size={22} color={active.length > 0 ? Colors.onAccent : Colors.text} />
            {active.length > 0 && (
              <View style={styles.count}>
                <Text style={styles.countText}>{active.length}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.chips}>
          {CONDITIONS.map((c) => (
            <Chip
              key={c}
              label={CONDITION_LABELS[c]}
              selected={condition === c}
              onPress={() => setCondition(condition === c ? null : c)}
            />
          ))}
        </View>

        {active.length > 0 && (
          <View style={styles.chips}>
            {active.map((a) => <Chip key={a.label} label={a.label} removable onPress={a.remove} />)}
          </View>
        )}

        {searched && (
          <View style={styles.summary}>
            <View style={styles.found}>
              <Text style={styles.foundText} accessibilityLiveRegion="polite">
                {error ? 'Search failed' : loading && items.length === 0 ? 'Searching…'
                  : `${total.toLocaleString()} ${total === 1 ? 'car' : 'cars'} ${narrowed ? 'found' : 'for sale'}`}
              </Text>
              {loading && items.length > 0 && <ActivityIndicator size="small" color={Colors.accent} />}
            </View>
            <TouchableOpacity
              style={styles.sortBtn}
              onPress={() => setSheet('sort')}
              accessibilityRole="button"
              accessibilityLabel={`Sort: ${SORTS[sort]}`}
            >
              <Ionicons name="swap-vertical" size={16} color={Colors.accent} />
              <Text style={styles.sortText}>{SORTS[sort]}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {!searched ? (
        <View style={styles.empty}>
          <View style={styles.startIcon}>
            <Ionicons name="car-sport-outline" size={40} color={Colors.accent} />
          </View>
          <Text style={styles.emptyTitle}>What car are you looking for?</Text>
          <Text style={styles.emptyText}>
            Type a make, model, year or area, or choose filters. Then press Search.
          </Text>
          <GradientButton label="Search cars" onPress={search} size="md" style={styles.emptyBtn} />
        </View>
      ) : (
        <FlatList
          // A new search starts from the top of the list
          key={JSON.stringify([query, condition, filters, sort])}
          data={error && !items.length ? [] : items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ResultCard item={item} />}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={6}
          onRefresh={reload}
          refreshing={false}
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          ListEmptyComponent={
            loading ? (
              <ActivityIndicator size="large" color={Colors.accent} style={styles.empty} />
            ) : (
              <View style={styles.empty}>
                <Ionicons name={error ? 'cloud-offline-outline' : 'car-outline'} size={44} color={Colors.textDim} />
                <Text style={styles.emptyTitle}>
                  {error ? 'We could not load cars' : narrowed ? 'No cars match your search' : 'No cars for sale yet'}
                </Text>
                <Text style={styles.emptyText}>
                  {error || (narrowed ? 'Try a different spelling or fewer filters.' : 'Please check back soon.')}
                </Text>
                {(error || narrowed) && (
                  <GradientButton
                    label={error ? 'Try again' : 'Show all cars'}
                    onPress={error ? reload : showAll}
                    size="md"
                    style={styles.emptyBtn}
                  />
                )}
              </View>
            )
          }
          ListFooterComponent={
            error && items.length > 0
              ? <Chip label="Could not load more. Try again" onPress={loadMore} />
              : null
          }
        />
      )}

      <SearchFilters
        visible={sheet === 'filters'}
        filters={filters}
        onChange={change}
        onClose={() => setSheet(null)}
        onShow={() => { setSheet(null); search(); }}
        total={!searched || loading || error ? null : total}
      />

      <BottomSheet visible={sheet === 'sort'} title="Sort by" onClose={() => setSheet(null)}>
        {(Object.keys(SORTS) as SearchSort[]).map((s) => (
          <TouchableOpacity
            key={s}
            style={styles.sortRow}
            onPress={() => { setSort(s); setSheet(null); }}
            accessibilityRole="button"
            accessibilityState={{ selected: s === sort }}
          >
            <Text style={[styles.sortRowText, s === sort && styles.sortRowOn]}>{SORTS[s]}</Text>
            {s === sort && <Ionicons name="checkmark" size={20} color={Colors.accent} />}
          </TouchableOpacity>
        ))}
      </BottomSheet>
    </ScreenBackground>
  );
}

// The bar around the field already shows when it is in use
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  top: { paddingHorizontal: Spacing.md, paddingTop: Spacing.md, gap: 12 },
  searchRow: { flexDirection: 'row', gap: 10 },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 50,
    paddingLeft: 18,
    paddingRight: 4,
    borderRadius: 25,
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    ...Elevation.sm,
  },
  searchBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
  },
  searchBarActive: { borderColor: Colors.accent },
  searchInput: { flex: 1, minWidth: 0, height: '100%', color: Colors.text, fontSize: FontSize.md },
  filterBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    ...Elevation.sm,
  },
  filterBtnOn: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  count: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.gold,
  },
  countText: { color: Colors.text, fontSize: FontSize.xs, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
  found: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  foundText: { color: Colors.text, fontSize: FontSize.md, fontWeight: '800' },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 },
  sortText: { color: Colors.accent, fontSize: FontSize.sm, fontWeight: '700' },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    borderTopWidth: 1,
    borderTopColor: Colors.hairline,
  },
  sortRowText: { color: Colors.text, fontSize: FontSize.md },
  sortRowOn: { color: Colors.accent, fontWeight: '700' },
  list: { paddingHorizontal: Spacing.md, paddingTop: Spacing.xs, paddingBottom: Spacing.xl },
  empty: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xxl, paddingHorizontal: Spacing.lg },
  startIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
    backgroundColor: Colors.accentTintStrong,
  },
  emptyTitle: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '800', textAlign: 'center' },
  emptyText: { color: Colors.textMuted, fontSize: FontSize.md, textAlign: 'center' },
  emptyBtn: { marginTop: Spacing.sm, minWidth: 170, borderRadius: BorderRadius.md },
});
