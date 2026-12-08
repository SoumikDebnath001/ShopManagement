import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { OrderFormModal } from '@/components/order-form-modal';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { ordersApi } from '@/lib/api';
import { formatDateTime } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import type { Order, OrderInput, OrderStatus } from '@/types/orders';

const who = (a?: Order['createdBy']) => (a ? `${a.username ?? 'Unknown'}${a.role === 'admin' ? ' (Admin)' : ''}` : '');

// Shared by admin and employee: Pending orders, and Completed ones (delivered / stocked).
export function OrdersScreen() {
  const { session } = useAuth();
  const api = useMemo(() => ordersApi(session?.role ?? 'employee'), [session?.role]);
  const [tab, setTab] = useState<OrderStatus>('pending');
  const [orders, setOrders] = useState<Order[]>([]);
  const [counts, setCounts] = useState({ pending: 0, completed: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Order | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.list(tab);
      setOrders(r.orders);
      setCounts(r.counts);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, tab]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load])
  );

  const save = async (data: OrderInput) => {
    if (editing) await api.update(editing._id, data);
    else await api.create(data);
    setFormOpen(false);
    setEditing(null);
    load();
  };

  const setStatus = async (o: Order, status: OrderStatus) => {
    setBusy(o._id);
    try {
      await api.update(o._id, { status });
      await load();
    } catch (e) {
      Alert.alert('Could not update', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const remove = (o: Order) =>
    Alert.alert('Delete order?', 'This order will be removed for good.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.remove(o._id);
            load();
          } catch (e) {
            Alert.alert('Could not delete', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);

  return (
    <>
      <FlatList
        data={orders}
        keyExtractor={(o) => o._id}
        contentInsetAdjustmentBehavior="automatic"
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
            <Button
              title="Add order"
              onPress={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            />
            <View style={styles.tabs} accessibilityRole="tablist">
              {(['pending', 'completed'] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setTab(t)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === t }}
                  style={[styles.tab, tab === t && styles.tabOn]}>
                  <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>
                    {t === 'pending' ? 'Pending' : 'Completed'} ({counts[t]})
                  </Text>
                </Pressable>
              ))}
            </View>
            <ErrorBanner message={error} />
            {loading ? <ActivityIndicator color={colors.primary} /> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? undefined : (
            <Text style={styles.empty}>{tab === 'pending' ? 'No pending orders.' : 'No completed orders yet.'}</Text>
          )
        }
        renderItem={({ item: o }) => (
          <View style={[styles.card, o.status === 'completed' && styles.cardDone]}>
            <Text style={styles.details}>{o.details}</Text>

            {o.customerName || o.customerPhone ? (
              <View style={styles.customer}>
                <MaterialCommunityIcons name="account-outline" size={16} color={colors.textMuted} />
                <Text style={styles.customerText} selectable>
                  {[o.customerName, o.customerPhone && formatPhone(o.customerPhone)].filter(Boolean).join(' · ')}
                </Text>
              </View>
            ) : null}

            <Text style={styles.meta}>
              Ordered {formatDateTime(o.createdAt)} · by {who(o.createdBy)}
            </Text>
            {o.status === 'completed' && o.completedAt ? (
              <Text style={[styles.meta, { color: '#1E7B34' }]}>
                Completed {formatDateTime(o.completedAt)} · by {who(o.completedBy)}
              </Text>
            ) : null}

            <View style={styles.actions}>
              {o.status === 'pending' ? (
                <Button
                  title="Mark completed"
                  onPress={() => setStatus(o, 'completed')}
                  loading={busy === o._id}
                  style={{ flex: 1 }}
                />
              ) : (
                <Button
                  title="Move to pending"
                  variant="outline"
                  onPress={() => setStatus(o, 'pending')}
                  loading={busy === o._id}
                  style={{ flex: 1 }}
                />
              )}
              <Pressable
                onPress={() => {
                  setEditing(o);
                  setFormOpen(true);
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Edit order"
                style={styles.iconBtn}>
                <MaterialCommunityIcons name="pencil-outline" size={22} color={colors.primary} />
              </Pressable>
              <Pressable onPress={() => remove(o)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Delete order" style={styles.iconBtn}>
                <MaterialCommunityIcons name="trash-can-outline" size={22} color={colors.danger} />
              </Pressable>
            </View>
          </View>
        )}
      />

      <OrderFormModal
        visible={formOpen}
        order={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSave={save}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md },
  tabs: { flexDirection: 'row', backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.xs },
  tab: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.sm, alignItems: 'center' },
  tabOn: { backgroundColor: colors.surface },
  tabText: { fontSize: 15, fontWeight: '600', color: colors.textMuted },
  tabTextOn: { color: colors.primary },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: spacing.xl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardDone: { opacity: 0.9 },
  details: { fontSize: 16, lineHeight: 23, color: colors.text },
  customer: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  customerText: { fontSize: 14, fontWeight: '600', color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
