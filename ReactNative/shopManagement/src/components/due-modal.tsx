import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { PhoneField } from '@/components/phone-field';
import { SheetModal } from '@/components/sheet-modal';
import { TextField } from '@/components/text-field';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { billingDueApi } from '@/lib/api';
import { formatMoney } from '@/lib/money';
import { isValidPhone, PHONE_ERROR } from '@/lib/phone';
import type { Bill } from '@/types/bills';
import type { Customer, Due, NewDue } from '@/types/dues';


type Lookup =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'new' }
  | { state: 'found'; customer: Customer; openBalance: number };

type Props = {
  visible: boolean;
  billTotal: number;
  items: NewDue['items'];
  onClose: () => void;
  onCreated: (due: Due, amount: number, bill: Bill) => void;
};

// "Put this bill on due": customer name + optional phone. A known phone number
// brings the customer back and the bill is added to what they already owe.
export function DueModal({ visible, billTotal, items, onClose, onCreated }: Props) {
  const { session } = useAuth();
  const api = useMemo(() => billingDueApi(session?.role ?? 'employee'), [session?.role]);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [lookup, setLookup] = useState<Lookup>({ state: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName('');
    setPhone('');
    setLookup({ state: 'idle' });
    setError(null);
  }, [visible]);

  // Look the customer up as soon as the phone number is complete.
  useEffect(() => {
    const p = phone;
    if (!visible || !isValidPhone(p)) {
      setLookup({ state: 'idle' });
      return;
    }
    setLookup({ state: 'checking' });
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const found = await api.findCustomer(p);
        if (cancelled) return;
        if (found) {
          setLookup({ state: 'found', customer: found.customer, openBalance: found.openBalance });
          setName(found.customer.name);
        } else {
          setLookup({ state: 'new' });
        }
      } catch {
        if (!cancelled) setLookup({ state: 'idle' });
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phone, visible, api]);

  const found = lookup.state === 'found' ? lookup : null;

  const save = async () => {
    const p = phone;
    if (!name.trim()) return setError('Enter the customer name.');
    if (p && !isValidPhone(p)) return setError(PHONE_ERROR);
    setError(null);
    setSaving(true);
    try {
      const { due, amount, bill } = await api.createDue({
        customer: { name: name.trim(), ...(p && { phone: p }) },
        items,
      });
      onCreated(due, amount, bill);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the due.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal visible={visible} title="Add to Due" onClose={() => !saving && onClose()}>
      <View style={styles.amountBox}>
        <Text style={styles.amountLabel}>This bill</Text>
        <Text style={styles.amount}>{formatMoney(billTotal)}</Text>
      </View>

      <PhoneField
        label="Phone number (optional)"
        value={phone}
        onChangeText={setPhone}
        hint="Finds a returning customer. Without a number the customer can't be found again later."
      />

      {lookup.state === 'checking' ? (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color={colors.textMuted} />
          <Text style={styles.muted}>Looking up customer…</Text>
        </View>
      ) : null}
      {lookup.state === 'new' ? (
        <View style={styles.statusRow}>
          <MaterialCommunityIcons name="account-plus-outline" size={16} color={colors.textMuted} />
          <Text style={styles.muted}>New customer.</Text>
        </View>
      ) : null}
      {found ? (
        <View style={styles.found}>
          <MaterialCommunityIcons name="account-check" size={22} color="#1E7B34" />
          <View style={{ flex: 1 }}>
            <Text style={styles.foundName}>{found.customer.name}</Text>
            <Text style={styles.foundMeta}>
              {found.openBalance > 0 ? `Already owes ${formatMoney(found.openBalance)}` : 'No pending due'}
            </Text>
          </View>
        </View>
      ) : null}

      <TextField
        label="Customer name"
        value={name}
        onChangeText={setName}
        editable={!found}
        placeholder="e.g. Ramesh Kumar"
        maxLength={80}
        hint={found ? 'Returning customer. Change the name in the Dues section if needed.' : undefined}
      />

      {found && found.openBalance > 0 ? (
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total due after this bill</Text>
          <Text style={styles.totalValue}>{formatMoney(found.openBalance + billTotal)}</Text>
        </View>
      ) : null}

      <ErrorBanner message={error} />
      <Button title="Add due" onPress={save} loading={saving} disabled={lookup.state === 'checking'} />
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  amountBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  amountLabel: { fontSize: 15, color: colors.text },
  amount: { fontSize: 22, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: -spacing.sm },
  muted: { fontSize: 13, color: colors.textMuted },
  found: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: '#E6F4EA',
    marginTop: -spacing.sm,
  },
  foundName: { fontSize: 15, fontWeight: '700', color: colors.text },
  foundMeta: { fontSize: 13, color: colors.textMuted },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  totalLabel: { fontSize: 14, color: colors.textMuted },
  totalValue: { fontSize: 18, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
});
