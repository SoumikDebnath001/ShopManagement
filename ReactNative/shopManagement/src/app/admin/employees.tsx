import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { EmployeeFormModal } from '@/components/employee-form-modal';
import { ErrorBanner } from '@/components/error-banner';
import { colors, radius, spacing } from '@/constants/theme';
import { adminApi } from '@/lib/api';
import { formatPhone } from '@/lib/phone';
import type { Employee } from '@/types/auth';

const isActive = (e: Employee) => e.isActive !== false;

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Form pop-up: closed, adding (null) or editing an employee.
  const [form, setForm] = useState<{ open: boolean; employee: Employee | null }>({ open: false, employee: null });
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { employees } = await adminApi.listEmployees();
      setEmployees(employees);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load employees.');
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

  const replace = (updated: Employee) =>
    setEmployees((list) => list.map((e) => (e._id === updated._id ? updated : e)));

  const run = async (id: string, action: () => Promise<void>) => {
    setBusyId(id);
    try {
      await action();
    } catch (e) {
      Alert.alert('Something went wrong', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleAccess = (emp: Employee) => {
    const revoke = isActive(emp);
    Alert.alert(
      revoke ? 'Revoke access' : 'Restore access',
      revoke
        ? `${emp.username} will be logged out of all devices and will not be able to log in until you restore access.`
        : `${emp.username} will be able to log in again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: revoke ? 'Revoke' : 'Restore',
          style: revoke ? 'destructive' : 'default',
          onPress: () =>
            run(emp._id, async () => {
              const { employee } = await adminApi.setEmployeeAccess(emp._id, !revoke);
              replace(employee);
            }),
        },
      ]
    );
  };

  const remove = (emp: Employee) =>
    Alert.alert('Delete employee', `Delete ${emp.username} permanently? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          run(emp._id, async () => {
            await adminApi.deleteEmployee(emp._id);
            setEmployees((list) => list.filter((e) => e._id !== emp._id));
          }),
      },
    ]);

  const activeCount = employees.filter(isActive).length;

  return (
    <>
      <FlatList
        data={employees}
        keyExtractor={(e) => e._id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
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
          <View style={styles.header}>
            <View style={styles.stats}>
              <Stat value={employees.length} label="Total" />
              <Stat value={activeCount} label="Active" />
              <Stat value={employees.length - activeCount} label="Revoked" />
            </View>
            <Button title="Add employee" onPress={() => setForm({ open: true, employee: null })} />
            <ErrorBanner message={error} />
            {employees.length ? <Text style={styles.section}>All employees</Text> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
          ) : (
            <Text style={styles.empty}>No employees yet. Add your first one above.</Text>
          )
        }
        renderItem={({ item }) => {
          const active = isActive(item);
          const busy = busyId === item._id;
          return (
            <View style={[styles.card, !active && styles.cardRevoked]}>
              <View style={styles.cardTop}>
                <View style={[styles.avatar, !active && { backgroundColor: colors.border }]}>
                  <Text style={[styles.avatarText, !active && { color: colors.textMuted }]}>
                    {item.username.slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={styles.name}>{item.username}</Text>
                    <Text style={[styles.badge, active ? styles.badgeActive : styles.badgeRevoked]}>
                      {active ? 'Active' : 'Revoked'}
                    </Text>
                  </View>
                  <Text style={styles.meta} selectable>
                    {item.email}
                  </Text>
                  <Text style={styles.meta} selectable>
                    {formatPhone(item.phone)}
                  </Text>
                </View>
                {busy ? <ActivityIndicator color={colors.primary} /> : null}
              </View>

              <View style={styles.actions}>
                <Action
                  icon="pencil-outline"
                  label="Edit"
                  disabled={busy}
                  onPress={() => setForm({ open: true, employee: item })}
                />
                <Action
                  icon={active ? 'account-cancel-outline' : 'account-check-outline'}
                  label={active ? 'Revoke' : 'Restore'}
                  disabled={busy}
                  onPress={() => toggleAccess(item)}
                />
                <Action icon="trash-can-outline" label="Delete" danger disabled={busy} onPress={() => remove(item)} />
              </View>
            </View>
          );
        }}
      />

      <EmployeeFormModal
        visible={form.open}
        employee={form.employee}
        onClose={() => setForm({ open: false, employee: null })}
        onSaved={(employee, created) => {
          setForm({ open: false, employee: null });
          if (created) {
            setEmployees((list) => [employee, ...list]);
            Alert.alert('Employee added', `${employee.username} can now log in.`);
          } else {
            replace(employee);
          }
        }}
      />
    </>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

function Action({
  icon,
  label,
  onPress,
  danger,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  const color = danger ? colors.danger : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.action, (pressed || disabled) && { opacity: 0.6 }]}>
      <MaterialCommunityIcons name={icon} size={18} color={color} />
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.lg, marginBottom: spacing.sm },
  stats: { flexDirection: 'row', gap: spacing.md },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  statValue: { fontSize: 26, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.textMuted, fontSize: 13 },
  section: { fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase' },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: spacing.xl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    padding: spacing.md,
    gap: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardRevoked: { backgroundColor: '#F4F4F4' },
  cardTop: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.primary, fontWeight: '700', fontSize: 18 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  badgeActive: { backgroundColor: '#E6F4EA', color: '#1E7B34' },
  badgeRevoked: { backgroundColor: colors.border, color: colors.textMuted },
  meta: { fontSize: 13, color: colors.textMuted },
  actions: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  actionText: { fontSize: 14, fontWeight: '600' },
});
