import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { SheetModal } from '@/components/sheet-modal';
import { TextField } from '@/components/text-field';
import { colors, radius, spacing } from '@/constants/theme';
import { formatMoney, roundMoney } from '@/lib/money';

export type CustomItem = { key: string; name: string; price: number; qty: number; discount: number };
/** What the pop-up edits: an existing custom line, or a new one (key null). */
export type CustomEdit = Omit<CustomItem, 'key'> & { key: string | null };

type Props = {
  item: CustomEdit | null;
  onSave: (item: Omit<CustomItem, 'key'>) => void;
  onRemove: () => void;
  onClose: () => void;
};

export const NEW_CUSTOM: CustomEdit = { key: null, name: '', price: 0, qty: 1, discount: 0 };

// A general item typed at the counter, e.g. "Pen" at ₹5 × 10. It goes on the
// bill only; nothing is added to the product list and no stock changes.
export function CustomItemModal({ item, onSave, onRemove, onClose }: Props) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('1');
  const [discount, setDiscount] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setName(item.name);
    setPrice(item.price ? String(item.price) : '');
    setQty(String(item.qty));
    setDiscount(item.discount ? String(item.discount) : '');
    setError(null);
  }, [item]);

  const p = price.trim() ? Number(price) : 0;
  const q = Number.parseInt(qty, 10) || 0;
  const d = discount.trim() ? Number(discount) : 0;
  const gross = roundMoney((Number.isFinite(p) ? p : 0) * q);
  const step = (delta: number) => setQty(String(Math.max(1, q + delta)));

  const save = () => {
    if (!name.trim()) return setError('Enter the item name, e.g. Pen.');
    if (!Number.isFinite(p) || p <= 0) return setError('Enter the selling price per item.');
    if (q < 1) return setError('Quantity must be at least 1.');
    if (!Number.isFinite(d) || d < 0) return setError('Discount must be 0 or more.');
    if (d > gross) return setError(`Discount can be at most ${formatMoney(gross)}.`);
    onSave({ name: name.trim(), price: roundMoney(p), qty: q, discount: roundMoney(d) });
  };

  return (
    <SheetModal
      visible={!!item}
      title={item?.key ? 'Edit custom item' : 'Custom item'}
      intro="For general items like pens or copies. It is added to this bill only, not to your products."
      onClose={onClose}>
      <TextField label="Product name" value={name} onChangeText={setName} placeholder="e.g. Pen" maxLength={80} autoFocus={!item?.key} />
      <TextField
        label="Selling price (₹ per item)"
        value={price}
        onChangeText={(t) => setPrice(t.replace(/[^0-9.]/g, ''))}
        keyboardType="decimal-pad"
        placeholder="e.g. 5"
      />

      <Text style={styles.label}>Quantity</Text>
      <View style={styles.qtyRow}>
        <Pressable onPress={() => step(-1)} style={styles.step} accessibilityRole="button" accessibilityLabel="Less">
          <MaterialCommunityIcons name="minus" size={22} color={colors.primary} />
        </Pressable>
        <TextInput
          value={qty}
          onChangeText={(t) => setQty(t.replace(/[^0-9]/g, '').slice(0, 6))}
          keyboardType="number-pad"
          selectTextOnFocus
          style={styles.qtyInput}
          accessibilityLabel="Quantity"
        />
        <Pressable onPress={() => step(1)} style={styles.step} accessibilityRole="button" accessibilityLabel="More">
          <MaterialCommunityIcons name="plus" size={22} color={colors.primary} />
        </Pressable>
      </View>

      <TextField
        label="Discount (₹, optional)"
        value={discount}
        onChangeText={(t) => setDiscount(t.replace(/[^0-9.]/g, ''))}
        keyboardType="decimal-pad"
        placeholder="0"
      />

      <View style={styles.sum}>
        {d > 0 ? (
          <>
            <Row label={`${formatMoney(p || 0)} × ${q}`} value={formatMoney(gross)} />
            <Row label="Discount" value={`− ${formatMoney(d)}`} />
          </>
        ) : null}
        <View style={styles.row}>
          <Text style={styles.totalLabel}>Item total</Text>
          <Text style={styles.totalValue}>{formatMoney(Math.max(0, gross - (Number.isFinite(d) ? d : 0)))}</Text>
        </View>
      </View>

      <ErrorBanner message={error} />
      <View style={styles.actions}>
        {item?.key ? <Button title="Remove" variant="outline" onPress={onRemove} style={{ flex: 1 }} /> : null}
        <Button title={item?.key ? 'Update' : 'Add to bill'} onPress={save} style={{ flex: 1 }} />
      </View>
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
  muted: { fontSize: 13, color: colors.textMuted },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: -spacing.sm },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  step: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyInput: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    backgroundColor: colors.surface,
  },
  sum: { gap: spacing.xs, backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  totalLabel: { fontSize: 15, color: colors.text },
  totalValue: { fontSize: 20, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: spacing.md },
});
