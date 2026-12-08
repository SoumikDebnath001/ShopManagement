import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ErrorBanner } from "@/components/error-banner";
import { StatCard } from "@/components/stat-card";
import { PeriodFilterModal } from "@/components/period-filter-modal";
import { colors, radius, spacing } from "@/constants/theme";
import { dashboardApi } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import type { DashboardData, Period } from "@/types/dashboard";

// Dates are handled as local calendar dates (the phone's clock = the shop's clock).
const toKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const isCurrent = (d: Date, period: Period) => {
  const now = new Date();
  if (period === "year") return d.getFullYear() === now.getFullYear();
  if (period === "month")
    return (
      d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
    );
  return toKey(d) === toKey(now);
};

const label = (d: Date, period: Period) => {
  if (period === "year") return String(d.getFullYear());
  if (period === "month")
    return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

// Word used in card captions: "today", "this month", "in March 2026"…
const when = (d: Date, period: Period) => {
  if (isCurrent(d, period))
    return period === "day"
      ? "today"
      : period === "month"
        ? "this month"
        : "this year";
  return period === "day" ? `on ${label(d, period)}` : `in ${label(d, period)}`;
};

export default function DashboardPage() {
  const [filter, setFilter] = useState(() => ({
    period: "day" as Period,
    date: new Date(),
  }));
  const [filterOpen, setFilterOpen] = useState(false);
  const { period, date } = filter;
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await dashboardApi.get(period, toKey(date)));
      setError(null);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not load the dashboard.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period, date]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  const atLatest = isCurrent(date, period);
  const title = atLatest
    ? period === "day"
      ? "Today"
      : period === "month"
        ? "This month"
        : "This year"
    : label(date, period);
  const w = when(date, period);

  return (
    <ScrollView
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
    >
      {/* What is shown, and the Filter button */}
      <View style={styles.bar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.barTitle}>{title}</Text>
          {atLatest ? (
            <Text style={styles.barSub}>{label(date, period)}</Text>
          ) : null}
        </View>
        {!atLatest ? (
          <Pressable
            onPress={() => setFilter({ period: "day", date: new Date() })}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.reset}>Today</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => setFilterOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Filter, showing ${title}`}
          style={({ pressed }) => [
            styles.filterBtn,
            !(atLatest && period === "day") && styles.filterBtnOn,
            pressed && { opacity: 0.8 },
          ]}
        >
          <MaterialCommunityIcons
            name="filter-variant"
            size={18}
            color={
              !(atLatest && period === "day") ? colors.white : colors.primary
            }
          />
          <Text
            style={[
              styles.filterText,
              !(atLatest && period === "day") && { color: colors.white },
            ]}
          >
            Filter
          </Text>
        </Pressable>
      </View>

      <ErrorBanner message={error} />
      {loading && !data ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: spacing.xl }}
        />
      ) : null}

      {data ? (
        <>
          <View style={[styles.grid, loading && { opacity: 0.5 }]}>
            <StatCard
              icon="package-variant-closed"
              title="Total products"
              value={String(data.products)}
              caption="in your catalogue"
              onPress={() => router.navigate("/admin/products")}
            />
            <StatCard
              icon="shape-outline"
              title="Total categories"
              value={String(data.categories)}
              caption={`${data.subCategories} sub-categories`}
              onPress={() => router.navigate("/admin/categories")}
            />
            <StatCard
              icon="cash-register"
              title={`Sale ${w}`}
              value={formatMoney(data.sales.amount)}
              caption={`${data.sales.bills} bill${data.sales.bills === 1 ? "" : "s"}`}
              accent
            />
            <StatCard
              icon="cash-clock"
              title={`Due ${w}`}
              value={formatMoney(data.dues.given)}
              caption={`Collected ${formatMoney(data.dues.collected)}\nPending ${formatMoney(data.dues.outstanding)}`}
              onPress={() => router.navigate("/admin/dues")}
            />
            <StatCard
              icon="clipboard-list-outline"
              title={`Orders ${w}`}
              value={String(data.orders.total)}
              caption={`${data.orders.pending} pending now`}
              warn={data.orders.pending > 0}
              onPress={() => router.navigate("/admin/orders")}
            />
            <StatCard
              icon="package-variant-remove"
              title="Need restock"
              value={String(data.restock.count)}
              caption={`stock ${data.restock.threshold} or less`}
              warn={data.restock.count > 0}
              onPress={() => router.navigate("/admin/restock")}
            />
          </View>
        </>
      ) : null}
      <PeriodFilterModal
        visible={filterOpen}
        value={filter}
        onClose={() => setFilterOpen(false)}
        onApply={(f) => {
          setFilter(f);
          setFilterOpen(false);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  barTitle: { fontSize: 20, fontWeight: "700", color: colors.text },
  barSub: { fontSize: 13, color: colors.textMuted },
  reset: { fontSize: 14, fontWeight: "600", color: colors.primary },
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
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.md,
  },
});
