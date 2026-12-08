import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ErrorBanner } from '@/components/error-banner';
import { StatCard } from '@/components/stat-card';
import { colors, spacing } from '@/constants/theme';
import { dashboardApi } from '@/lib/api';
import { formatMoney } from '@/lib/money';
import type { EmployeeDashboard } from '@/types/employee-dashboard';

// Today only, no filter.
export default function EmployeeDashboardPage() {
  const [data, setData] = useState<EmployeeDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await dashboardApi.employee());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the dashboard.');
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
      }>
      <View>
        <Text style={styles.title}>Today</Text>
        <Text style={styles.sub}>
          {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </Text>
      </View>

      <ErrorBanner message={error} />
      {loading && !data ? <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} /> : null}

      {data ? (
        <View style={styles.grid}>
          <StatCard
            icon="cash-register"
            title="Total sale today"
            value={formatMoney(data.sales.amount)}
            caption="by you"
            accent
            onPress={() => router.navigate('/employee/bills')}
          />
          <StatCard
            icon="file-document-outline"
            title="Bills created"
            value={String(data.bills.count)}
            caption="by you today"
            onPress={() => router.navigate('/employee/bills')}
          />
          <StatCard
            icon="cash-clock"
            title="Due created today"
            value={formatMoney(data.dues.amount)}
            caption={`${data.dues.count} bill${data.dues.count === 1 ? '' : 's'} on due`}
          />
          <StatCard
            icon="package-variant-remove"
            title="Need restock"
            value={String(data.restock.count)}
            caption={`stock ${data.restock.threshold} or less`}
            warn={data.restock.count > 0}
            onPress={() => router.navigate('/employee/restock')}
          />
          <StatCard
            icon="clipboard-list-outline"
            title="Orders pending"
            value={String(data.orders.pending)}
            caption="waiting to be completed"
            warn={data.orders.pending > 0}
            onPress={() => router.navigate('/employee/orders')}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  sub: { fontSize: 13, color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md },
});
