import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { DateField } from '@/components/date-field';
import { SheetModal } from '@/components/sheet-modal';
import { colors, radius, spacing } from '@/constants/theme';
import type { Period } from '@/types/dashboard';

export type PeriodFilter = { period: Period; date: Date };

const PERIODS: { value: Period; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type Props = {
  visible: boolean;
  value: PeriodFilter;
  onApply: (f: PeriodFilter) => void;
  onClose: () => void;
};

// Choose what the dashboard shows: one day, one month, or one year.
// Changes take effect on "Apply".
export function PeriodFilterModal({ visible, value, onApply, onClose }: Props) {
  const [period, setPeriod] = useState<Period>(value.period);
  const [date, setDate] = useState(value.date);
  useEffect(() => {
    if (!visible) return;
    setPeriod(value.period);
    setDate(value.date);
  }, [visible, value]);

  const now = new Date();
  const year = date.getFullYear();
  const setYear = (y: number) => {
    const d = new Date(date);
    d.setFullYear(Math.min(y, now.getFullYear()), period === 'year' ? 0 : d.getMonth(), 1);
    if (d > now) d.setMonth(now.getMonth(), 1);
    setDate(d);
  };
  const isFutureMonth = (m: number) => year > now.getFullYear() || (year === now.getFullYear() && m > now.getMonth());

  return (
    <SheetModal visible={visible} title="Filter dashboard" onClose={onClose}>
      <Text style={styles.section}>Show</Text>
      <View style={styles.tabs}>
        {PERIODS.map((p) => (
          <Pressable
            key={p.value}
            onPress={() => setPeriod(p.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: period === p.value }}
            style={[styles.tab, period === p.value && styles.tabOn]}>
            <Text style={[styles.tabText, period === p.value && styles.tabTextOn]}>{p.label}</Text>
          </Pressable>
        ))}
      </View>

      {period === 'day' ? (
        <View style={{ flexDirection: 'row' }}>
          <DateField label="Date" value={date} onChange={(d) => d && setDate(d)} maximumDate={now} />
        </View>
      ) : (
        <>
          <Text style={styles.section}>Year</Text>
          <View style={styles.yearRow}>
            <Pressable onPress={() => setYear(year - 1)} hitSlop={10} accessibilityLabel="Previous year" style={styles.arrow}>
              <MaterialCommunityIcons name="chevron-left" size={28} color={colors.primary} />
            </Pressable>
            <Text style={styles.year}>{year}</Text>
            <Pressable
              onPress={() => setYear(year + 1)}
              disabled={year >= now.getFullYear()}
              hitSlop={10}
              accessibilityLabel="Next year"
              style={[styles.arrow, year >= now.getFullYear() && { opacity: 0.25 }]}>
              <MaterialCommunityIcons name="chevron-right" size={28} color={colors.primary} />
            </Pressable>
          </View>
        </>
      )}

      {period === 'month' ? (
        <>
          <Text style={styles.section}>Month</Text>
          <View style={styles.months}>
            {MONTHS.map((m, i) => {
              const on = date.getMonth() === i;
              const off = isFutureMonth(i);
              return (
                <Pressable
                  key={m}
                  disabled={off}
                  onPress={() => setDate(new Date(year, i, 1))}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, disabled: off }}
                  style={[styles.month, on && styles.monthOn, off && { opacity: 0.3 }]}>
                  <Text style={[styles.monthText, on && { color: colors.white }]}>{m}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      <View style={styles.actions}>
        <Button
          title="Today"
          variant="outline"
          onPress={() => onApply({ period: 'day', date: new Date() })}
          style={{ flex: 1 }}
        />
        <Button title="Apply" onPress={() => onApply({ period, date })} style={{ flex: 1 }} />
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase', marginBottom: -spacing.sm },
  tabs: { flexDirection: 'row', backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.xs },
  tab: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.sm, alignItems: 'center' },
  tabOn: { backgroundColor: colors.surface },
  tabText: { fontSize: 15, fontWeight: '600', color: colors.textMuted },
  tabTextOn: { color: colors.primary },
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { padding: spacing.xs },
  year: { fontSize: 20, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  months: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  month: {
    width: '22%',
    flexGrow: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  monthOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  monthText: { fontSize: 15, fontWeight: '600', color: colors.text },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
});
