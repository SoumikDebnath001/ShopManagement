import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { SheetModal } from '@/components/sheet-modal';
import { TextField } from '@/components/text-field';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { billingDueApi } from '@/lib/api';
import { formatMoney } from '@/lib/money';
import type { Bill, NewBill } from '@/types/bills';

type Props = {
  visible: boolean;
  subtotal: number;
  /** Sum of the items' own discounts. */
  discount: number;
  items: NewBill['items'];
  onClose: () => void;
  onCreated: (bill: Bill) => void;
};

// Full payment: choose "No name" (walk-in) or "Add name", optional discount,
// then the bill is generated straight away.
export function PaidModal({ visible, subtotal, discount, items, onClose, onCreated }: Props) {
  const { session } = useAuth();
  const api = useMemo(() => billingDueApi(session?.role ?? 'employee'), [session?.role]);
  const [withName, setWithName] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setWithName(false);
    setName('');
    setError(null);
  }, [visible]);

  const total = Math.round((subtotal - discount) * 100) / 100;

  const save = async () => {
    if (withName && !name.trim()) return setError('Enter the customer name, or choose No name.');
    setError(null);
    setSaving(true);
    try {
      const { bill } = await api.createBill({
        items,
        ...(withName && { customerName: name.trim() }),
      });
      onCreated(bill);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the bill.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal visible={visible} title="Full payment" onClose={() => !saving && onClose()}>
      <View style={styles.toggle} accessibilityRole="radiogroup">
        {[
          { v: false, label: 'No name' },
          { v: true, label: 'Add name' },
        ].map((o) => (
          <Pressable
            key={o.label}
            onPress={() => setWithName(o.v)}
            accessibilityRole="radio"
            accessibilityState={{ selected: withName === o.v }}
            style={[styles.opt, withName === o.v && styles.optOn]}>
            <Text style={[styles.optText, withName === o.v && styles.optTextOn]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>

      {withName ? (
        <TextField label="Customer name" value={name} onChangeText={setName} placeholder="e.g. Ramesh Kumar" maxLength={80} autoFocus />
      ) : (
        <Text style={styles.muted}>The bill will show “Customer”.</Text>
      )}

      <View style={styles.sum}>
        {discount > 0 ? (
          <>
            <Row label="Subtotal" value={formatMoney(subtotal)} />
            <Row label="Discount" value={`− ${formatMoney(discount)}`} />
          </>
        ) : null}
        <View style={styles.row}>
          <Text style={styles.totalLabel}>To pay</Text>
          <Text style={styles.totalValue}>{formatMoney(total)}</Text>
        </View>
      </View>

      <ErrorBanner message={error} />
      <Button title="Paid · Generate bill" onPress={save} loading={saving} />
    </SheetModal>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.muted}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: 'row', backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.xs },
  opt: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.sm, alignItems: 'center' },
  optOn: { backgroundColor: colors.surface },
  optText: { fontSize: 15, fontWeight: '600', color: colors.textMuted },
  optTextOn: { color: colors.primary },
  muted: { fontSize: 14, color: colors.textMuted },
  sum: { gap: spacing.xs, backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  totalLabel: { fontSize: 15, color: colors.text },
  totalValue: { fontSize: 22, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
});
