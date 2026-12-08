import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { DateField } from '@/components/date-field';
import { SelectField, type SelectOption } from '@/components/select-field';
import { SheetModal } from '@/components/sheet-modal';
import { colors, radius, spacing } from '@/constants/theme';

export type BillFilters = { from: Date | null; to: Date | null; createdBy: string; status: '' | 'paid' | 'due' };
export const NO_FILTERS: BillFilters = { from: null, to: null, createdBy: '', status: '' };

const STATUS: { value: BillFilters['status']; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'paid', label: 'Paid' },
  { value: 'due', label: 'On due' },
];

type Props = {
  visible: boolean;
  value: BillFilters;
  people: SelectOption[];
  onApply: (f: BillFilters) => void;
  onClose: () => void;
};

// All bill filters in one pop-up. Changes only take effect on "Apply".
export function BillFilterModal({ visible, value, people, onApply, onClose }: Props) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);
  const set = <K extends keyof BillFilters>(k: K, v: BillFilters[K]) => setDraft((d) => ({ ...d, [k]: v }));

  return (
    <SheetModal visible={visible} title="Filter bills" onClose={onClose}>
      <Text style={styles.section}>Date range</Text>
      <View style={styles.dates}>
        <DateField label="From" value={draft.from} onChange={(d) => set('from', d)} maximumDate={draft.to ?? new Date()} />
        <DateField
          label="To"
          value={draft.to}
          onChange={(d) => set('to', d)}
          minimumDate={draft.from ?? undefined}
          maximumDate={new Date()}
        />
      </View>

      {people.length > 1 ? (
        <SelectField
          label="Created by"
          placeholder="Everyone"
          options={people}
          value={draft.createdBy}
          onChange={(v) => set('createdBy', v)}
        />
      ) : null}

      <Text style={styles.section}>Status</Text>
      <View style={styles.tabs}>
        {STATUS.map((s) => (
          <Pressable
            key={s.value}
            onPress={() => set('status', s.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: draft.status === s.value }}
            style={[styles.tab, draft.status === s.value && styles.tabOn]}>
            <Text style={[styles.tabText, draft.status === s.value && styles.tabTextOn]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.actions}>
        <Button title="Reset" variant="outline" onPress={() => setDraft(NO_FILTERS)} style={{ flex: 1 }} />
        <Button title="Apply" onPress={() => onApply(draft)} style={{ flex: 1 }} />
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase' },
  dates: { flexDirection: 'row', gap: spacing.md, marginTop: -spacing.sm },
  tabs: { flexDirection: 'row', backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.xs, marginTop: -spacing.sm },
  tab: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.sm, alignItems: 'center' },
  tabOn: { backgroundColor: colors.surface },
  tabText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  tabTextOn: { color: colors.primary },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
});
