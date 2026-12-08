import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { BillDetailsModal } from "@/components/bill-details-modal";
import { billCreator, billCustomer } from "@/components/bill-view";
import {
  BillFilterModal,
  NO_FILTERS,
  type BillFilters,
} from "@/components/bill-filter-modal";
import { ErrorBanner } from "@/components/error-banner";
import type { SelectOption } from "@/components/select-field";
import { colors, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { adminApi, billsApiFor } from "@/lib/api";
import { formatDateTime, formatMoney } from "@/lib/money";
import type { Bill } from "@/types/bills";

const toKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const shortDate = (d: Date) =>
  d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// Admin: every bill, filter by who created it, edit. Employee: only the bills
// they created, view only (the server enforces this too).
export function BillsScreen() {
  const { session } = useAuth();
  const isAdmin = session?.role === "admin";
  const api = useMemo(
    () => billsApiFor(isAdmin ? "admin" : "employee"),
    [isAdmin],
  );
  const [filters, setFilters] = useState<BillFilters>(NO_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const { from, to, createdBy, status } = filters;
  const [people, setPeople] = useState<SelectOption[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [summary, setSummary] = useState({ count: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  // "Created by" choices: everyone, the admin, and each employee.
  useEffect(() => {
    if (!isAdmin) return;
    adminApi
      .listEmployees()
      .then(({ employees }) =>
        setPeople([
          { value: "", label: "Everyone" },
          ...(session
            ? [
                {
                  value: session.user._id,
                  label: `${session.user.username} (Admin)`,
                },
              ]
            : []),
          ...employees.map((e) => ({ value: e._id, label: e.username })),
        ]),
      )
      .catch(() => setPeople([{ value: "", label: "Everyone" }]));
  }, [session, isAdmin]);

  const filter = useMemo(
    () => ({
      from: from ? toKey(from) : undefined,
      to: to ? toKey(to) : undefined,
      createdBy: createdBy || undefined,
      status: status || undefined,
    }),
    [from, to, createdBy, status],
  );

  const load = useCallback(async () => {
    try {
      const r = await api.list(filter);
      setBills(r.bills);
      setSummary(r.summary);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load bills.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter, api]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  const activeCount =
    (from || to ? 1 : 0) + (createdBy ? 1 : 0) + (status ? 1 : 0);
  const filtered = activeCount > 0;
  // One-line description of the active filters, e.g. "1 Dec – 8 Dec · Ravi · Paid".
  const describe = [
    from || to
      ? `${from ? shortDate(from) : "Start"} – ${to ? shortDate(to) : "Today"}`
      : null,
    createdBy ? people.find((p) => p.value === createdBy)?.label : null,
    status === "paid" ? "Paid" : status === "due" ? "On due" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <FlatList
        // Long lists: draw only what is on screen (keeps scrolling smooth with 1000 rows).
        initialNumToRender={15}
        maxToRenderPerBatch={20}
        windowSize={7}
        removeClippedSubviews
        data={bills}
        keyExtractor={(b) => b._id}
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
            <View style={styles.bar}>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryText}>
                  {summary.count} bill{summary.count === 1 ? "" : "s"} ·{" "}
                  {formatMoney(summary.total)}
                </Text>
                {filtered ? (
                  <Text style={styles.active} numberOfLines={1}>
                    {describe}
                  </Text>
                ) : null}
              </View>
              {filtered ? (
                <Pressable
                  onPress={() => setFilters(NO_FILTERS)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Clear filters"
                >
                  <Text style={styles.reset}>Clear</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setFilterOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={
                  filtered ? `Filters, ${activeCount} active` : "Filters"
                }
                style={({ pressed }) => [
                  styles.filterBtn,
                  filtered && styles.filterBtnOn,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <MaterialCommunityIcons
                  name="filter-variant"
                  size={18}
                  color={filtered ? colors.white : colors.primary}
                />
                <Text
                  style={[
                    styles.filterText,
                    filtered && { color: colors.white },
                  ]}
                >
                  Filters{filtered ? ` (${activeCount})` : ""}
                </Text>
              </Pressable>
            </View>
            <ErrorBanner message={error} />
            {loading ? <ActivityIndicator color={colors.primary} /> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? undefined : (
            <Text style={styles.empty}>
              {filtered ? "No bills match these filters." : "No bills yet."}
            </Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => setOpenId(item._id)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name} numberOfLines={1}>
                {billCustomer(item)}
                {item.status === "due" ? (
                  <Text style={styles.dueTag}> DUE</Text>
                ) : null}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                #{item.number} · {billCreator(item)} ·{" "}
                {formatDateTime(item.createdAt)}
              </Text>
            </View>
            <Text style={styles.total}>{formatMoney(item.total)}</Text>
          </Pressable>
        )}
      />
      <BillFilterModal
        visible={filterOpen}
        value={filters}
        people={people}
        onClose={() => setFilterOpen(false)}
        onApply={(f) => {
          setFilters(f);
          setFilterOpen(false);
        }}
      />
      <BillDetailsModal
        billId={openId}
        onClose={() => setOpenId(null)}
        onChanged={load}
        readOnly={!isAdmin}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.sm },
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  active: { fontSize: 12, color: colors.primary, marginTop: 2 },
  filterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  filterBtnOn: { backgroundColor: colors.primary },
  filterText: { fontSize: 14, fontWeight: "600", color: colors.primary },
  reset: { color: colors.primary, fontSize: 14, fontWeight: "600" },
  summaryText: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  empty: {
    textAlign: "center",
    color: colors.textMuted,
    marginTop: spacing.xl,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  name: { fontSize: 16, fontWeight: "600", color: colors.text },
  dueTag: { fontSize: 12, fontWeight: "700", color: colors.danger },
  meta: { fontSize: 12, color: colors.textMuted },
  total: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
});
