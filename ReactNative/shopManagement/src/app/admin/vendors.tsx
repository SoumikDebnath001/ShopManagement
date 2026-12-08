import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { VendorDetailsModal } from '@/components/vendor-details-modal';
import { VendorFormModal } from '@/components/vendor-form-modal';
import { colors, radius, spacing } from '@/constants/theme';
import { vendorsApi } from '@/lib/api';
import { formatMoney } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import type { Vendor } from '@/types/vendors';

export default function VendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [totalDue, setTotalDue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await vendorsApi.list();
      setVendors(r.vendors);
      setTotalDue(r.totalDue);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load vendors.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter((v) => v.name.toLowerCase().includes(q) || v.phone?.includes(q));
  }, [vendors, query]);

  return (
    <>
      <FlatList
        data={shown}
        keyExtractor={(v) => v._id}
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
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            {/* Total due at the top */}
            <View style={styles.total}>
              <Text style={styles.totalLabel}>Total due to vendors</Text>
              <Text style={styles.totalValue}>{formatMoney(totalDue)}</Text>
              <Text style={styles.totalMeta}>
                {vendors.filter((v) => v.due > 0).length} of {vendors.length} vendor{vendors.length === 1 ? '' : 's'} owed
              </Text>
            </View>
            <Button title="Add vendor" onPress={() => setAddOpen(true)} />
            {vendors.length > 5 ? (
              <View style={styles.searchBox}>
                <MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search vendor or phone…"
                  placeholderTextColor={colors.textMuted}
                  style={styles.searchInput}
                />
              </View>
            ) : null}
            <ErrorBanner message={error} />
            {loading ? <ActivityIndicator color={colors.primary} /> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? undefined : (
            <Text style={styles.empty}>{query ? 'No vendor matches.' : 'No vendors yet. Tap “Add vendor”.'}</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => setOpenId(item._id)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.meta}>{item.phone ? formatPhone(item.phone) : 'No phone'}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.due, item.due === 0 && { color: '#1E7B34' }]}>{formatMoney(item.due)}</Text>
              <Text style={styles.meta}>{item.due === 0 ? 'Settled' : 'Due'}</Text>
            </View>
          </Pressable>
        )}
      />

      <VendorFormModal
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={() => {
          setAddOpen(false);
          load();
        }}
      />
      <VendorDetailsModal vendorId={openId} onClose={() => setOpenId(null)} onChanged={load} />
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.sm },
  total: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: spacing.lg, gap: 2 },
  totalLabel: { fontSize: 14, color: 'rgba(255,255,255,0.9)' },
  totalValue: { fontSize: 30, fontWeight: '700', color: colors.white, fontVariant: ['tabular-nums'] },
  totalMeta: { fontSize: 12, color: 'rgba(255,255,255,0.85)' },
  searchBox: {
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
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: spacing.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted },
  due: { fontSize: 16, fontWeight: '700', color: colors.danger, fontVariant: ['tabular-nums'] },
});
