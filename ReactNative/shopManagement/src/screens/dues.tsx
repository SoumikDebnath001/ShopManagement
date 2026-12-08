import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { DueDetailsModal } from "@/components/due-details-modal";
import { ErrorBanner } from "@/components/error-banner";
import { colors, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { duesApiFor } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import type { Due } from "@/types/dues";

type Tab = "open" | "cleared";

// Same for admin and employee: open dues, history, payments. No delete.
export function DuesScreen() {
  const { session } = useAuth();
  const duesApi = useMemo(
    () => duesApiFor(session?.role ?? "employee"),
    [session?.role],
  );
  const [tab, setTab] = useState<Tab>("open");
  const [dues, setDues] = useState<Due[]>([]);
  const [outstanding, setOutstanding] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(
    async (which: Tab) => {
      try {
        const res = await duesApi.list(which);
        setDues(res.dues);
        setOutstanding(res.outstanding);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load dues.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [duesApi],
  );

  useFocusEffect(
    useCallback(() => {
      load(tab);
    }, [load, tab]),
  );

  const switchTab = (t: Tab) => {
    if (t === tab) return;
    setTab(t);
    setDues([]);
    setLoading(true);
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return dues;
    return dues.filter(
      (d) =>
        d.customer.name.toLowerCase().includes(q) ||
        d.customer.phone?.includes(q),
    );
  }, [dues, query]);

  return (
    <>
      <FlatList
        // Long lists: draw only what is on screen (keeps scrolling smooth with 1000 rows).
        initialNumToRender={15}
        maxToRenderPerBatch={20}
        windowSize={7}
        removeClippedSubviews
        data={visible}
        keyExtractor={(d) => d._id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={() => {
              setRefreshing(true);
              load(tab);
            }}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.summary}>
              <Text style={styles.summaryLabel}>Total outstanding</Text>
              <Text style={styles.summaryValue}>
                {formatMoney(outstanding)}
              </Text>
            </View>

            {/* Due | History */}
            <View style={styles.tabs} accessibilityRole="tablist">
              {(
                [
                  ["open", "Due"],
                  ["cleared", "History"],
                ] as const
              ).map(([value, label]) => (
                <Pressable
                  key={value}
                  onPress={() => switchTab(value)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === value }}
                  style={[styles.tab, tab === value && styles.tabActive]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      tab === value && styles.tabTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search customer name or phone…"
              placeholderTextColor={colors.textMuted}
              style={styles.search}
              autoCorrect={false}
            />
            <ErrorBanner message={error} />
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator
              color={colors.primary}
              style={{ marginTop: spacing.xl }}
            />
          ) : (
            <Text style={styles.empty}>
              {query
                ? "No customer matches your search."
                : tab === "open"
                  ? "No pending dues."
                  : "No cleared dues yet."}
            </Text>
          )
        }
        renderItem={({ item: d }) => (
          <Pressable
            onPress={() => setSelected(d._id)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: colors.primarySoft },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>
                {d.customer.name}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {d.customer.phone ? formatPhone(d.customer.phone) : "No phone"}{" "}
                ·{" "}
                {tab === "open"
                  ? `updated ${new Date(d.updatedAt).toLocaleDateString()}`
                  : `cleared ${d.clearedAt ? new Date(d.clearedAt).toLocaleDateString() : ""}`}
              </Text>
            </View>
            <Text
              style={[styles.amount, tab === "cleared" && { color: "#1E7B34" }]}
            >
              {formatMoney(tab === "open" ? d.balance : d.total)}
            </Text>
            <MaterialCommunityIcons
              name="chevron-right"
              size={22}
              color={colors.textMuted}
            />
          </Pressable>
        )}
      />

      <DueDetailsModal
        dueId={selected}
        onClose={() => setSelected(null)}
        onChanged={() => load(tab)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.sm },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  summary: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  summaryLabel: { fontSize: 13, color: colors.textMuted },
  summaryValue: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.primary,
    fontVariant: ["tabular-nums"],
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.xs,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.sm,
    alignItems: "center",
  },
  tabActive: { backgroundColor: colors.surface },
  tabText: { fontSize: 15, fontWeight: "600", color: colors.textMuted },
  tabTextActive: { color: colors.primary },
  search: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  empty: {
    textAlign: "center",
    color: colors.textMuted,
    marginTop: spacing.xl,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 64,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  name: { fontSize: 16, fontWeight: "600", color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted },
  amount: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.primary,
    fontVariant: ["tabular-nums"],
  },
});
