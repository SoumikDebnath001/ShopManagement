import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ErrorBanner } from '@/components/error-banner';
import { RestockModal, type RestockTarget } from '@/components/restock-modal';
import { ScannerModal } from '@/components/scanner-modal';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { productLookupApi, restockApi } from '@/lib/api';
import { formatDateTime } from '@/lib/money';
import type { Product } from '@/types/catalog';
import type { LowStockItem, RestockEntry } from '@/types/restock';

const normalize = (s: string) => s.trim().toLowerCase();

// Shared by admin and employee: items that need restocking at the top, then
// search / scan any product to add stock, then the latest restocks.
export function RestockScreen() {
  const { session } = useAuth();
  const role = session?.role ?? 'employee';
  const api = useMemo(() => restockApi(role), [role]);
  const lookup = useMemo(() => productLookupApi(role), [role]);

  const [needed, setNeeded] = useState<LowStockItem[]>([]);
  const [threshold, setThreshold] = useState(5);
  const [recent, setRecent] = useState<RestockEntry[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<RestockTarget | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, p] = await Promise.all([api.get(), lookup.list()]);
      setNeeded(r.needed);
      setThreshold(r.threshold);
      setRecent(r.recent);
      setProducts(p.products);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load restock.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, lookup]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const results = useMemo(() => {
    const q = normalize(query);
    if (!q) return [];
    return products.filter((p) => [p.name, p.sku].some((v) => v?.toLowerCase().includes(q))).slice(0, 8);
  }, [products, query]);

  const onScanned = async (code: string) => {
    setScannerOpen(false);
    const key = normalize(code);
    let p = products.find((x) => x.sku && normalize(x.sku) === key) ?? null;
    if (!p) {
      try {
        p = await lookup.findByCode(code);
      } catch (e) {
        Alert.alert('Could not look up the code', e instanceof Error ? e.message : 'Please try again.');
        return;
      }
    }
    if (p) setTarget(p);
    else Alert.alert('Not found', `No product has the code ${code}.`);
  };

  const save = async (qty: number, note: string) => {
    if (!target) return;
    const { message } = await api.add(target._id, qty, note);
    setTarget(null);
    setQuery('');
    load();
    Alert.alert('Stock added', message);
  };

  return (
    <>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }>
        <ErrorBanner message={error} />

        {/* Needs restock: at the top */}
        <View style={[styles.card, needed.length > 0 && styles.cardAlert]}>
          <View style={styles.cardHead}>
            <MaterialCommunityIcons
              name={needed.length ? 'alert-circle-outline' : 'check-circle-outline'}
              size={22}
              color={needed.length ? colors.danger : '#1E7B34'}
            />
            <Text style={styles.cardTitle}>
              {needed.length ? `Needs restock (${needed.length})` : 'Nothing needs restock'}
            </Text>
          </View>
          <Text style={styles.muted}>Products with {threshold} or fewer left. Tap one to add stock.</Text>
          {loading ? <ActivityIndicator color={colors.primary} /> : null}
          {needed.map((p) => (
            <Pressable
              key={p._id}
              onPress={() => setTarget(p)}
              accessibilityRole="button"
              accessibilityLabel={`${p.name}, ${p.stock === 0 ? 'out of stock' : `${p.stock} left`}. Add stock`}
              style={({ pressed }) => [styles.needRow, pressed && { backgroundColor: colors.primarySoft }]}>
              <Text style={styles.needName} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={[styles.needStock, p.stock === 0 && { color: colors.danger }]}>
                {p.stock === 0 ? 'Out of stock' : `${p.stock} left`}
              </Text>
              <MaterialCommunityIcons name="plus-circle" size={24} color={colors.primary} />
            </Pressable>
          ))}
        </View>

        {/* Any product */}
        <Text style={styles.section}>Add stock to any product</Text>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search product name or code…"
              placeholderTextColor={colors.textMuted}
              autoCorrect={false}
              style={styles.searchInput}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
                <MaterialCommunityIcons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => setScannerOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Scan barcode"
            style={({ pressed }) => [styles.scanButton, pressed && { opacity: 0.8 }]}>
            <MaterialCommunityIcons name="barcode-scan" size={26} color={colors.white} />
          </Pressable>
        </View>
        {query.trim() ? (
          <View style={styles.card}>
            {results.length ? (
              results.map((p) => (
                <Pressable
                  key={p._id}
                  onPress={() => setTarget(p)}
                  style={({ pressed }) => [styles.needRow, pressed && { backgroundColor: colors.primarySoft }]}>
                  <Text style={styles.needName} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={styles.needStock}>{p.stock} in stock</Text>
                  <MaterialCommunityIcons name="plus-circle" size={24} color={colors.primary} />
                </Pressable>
              ))
            ) : (
              <Text style={styles.muted}>No product matches “{query.trim()}”.</Text>
            )}
          </View>
        ) : null}

        {/* History */}
        {recent.length ? (
          <>
            <Text style={styles.section}>Recent restocks</Text>
            <View style={styles.card}>
              {recent.map((r) => (
                <View key={r._id} style={styles.histRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.needName} numberOfLines={1}>
                      {r.name}
                    </Text>
                    <Text style={styles.muted} numberOfLines={2}>
                      {r.by.username ?? 'Unknown'}
                      {r.by.role === 'admin' ? ' (Admin)' : ''} · {formatDateTime(r.createdAt)}
                      {r.note ? ` · ${r.note}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.added}>+{r.qty}</Text>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>

      <RestockModal product={target} onSave={save} onClose={() => setTarget(null)} />
      <ScannerModal visible={scannerOpen} title="Scan to restock" onScanned={onScanned} onClose={() => setScannerOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardAlert: { borderColor: colors.danger, borderWidth: 1 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  section: { fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase', marginTop: spacing.sm },
  needRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
  },
  needName: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  needStock: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  searchRow: { flexDirection: 'row', gap: spacing.sm },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: spacing.sm, color: colors.text },
  scanButton: {
    width: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  added: { fontSize: 16, fontWeight: '700', color: '#1E7B34', fontVariant: ['tabular-nums'] },
});
