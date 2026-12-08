import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { SheetModal } from '@/components/sheet-modal';
import { TextField } from '@/components/text-field';
import { colors, radius, spacing } from '@/constants/theme';
import { formatMoney, lineMaxDiscount, roundMoney } from '@/lib/money';
import type { Product } from '@/types/catalog';

export type ItemEdit = { product: Product; qty: number; discount: number; sellingPrice?: number; existing: boolean };

type Props = {
  item: ItemEdit | null;
  /** sellingPrice set = it replaces the product price and the discount. */
  onSave: (qty: number, discount: number, sellingPrice?: number) => void;
  onRemove: () => void;
  onClose: () => void;
};

// Pops up when a product is selected or scanned (or a bill line is tapped):
// set how many, and this item's own discount.
export function BillItemModal({ item, onSave, onRemove, onClose }: Props) {
  const [qty, setQty] = useState('1');
  const [discount, setDiscount] = useState('');
  const [selling, setSelling] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setQty(String(item.qty));
    setSelling(item.sellingPrice !== undefined ? String(item.sellingPrice) : '');
    setDiscount(item.sellingPrice === undefined && item.discount ? String(item.discount) : '');
    setError(null);
  }, [item]);

  if (!item) return <SheetModal visible={false} title="" onClose={onClose}>{null}</SheetModal>;
  const p = item.product;
  const q = Number.parseInt(qty, 10) || 0;
  const gross = roundMoney(p.price * q);
  // Buying price is only known on the admin's phone; for employees the server
  // checks it and just says the price is too low.
  const cost = p.costPrice && p.costPrice > 0 ? p.costPrice : 0;
  const max = Math.max(0, Math.min(lineMaxDiscount(p.price, Math.max(q, 0), p.discount), roundMoney(gross - cost * q)));
  const lowest = Math.max(roundMoney(p.price * (1 - (p.discount || 0) / 100)), cost);
  // A selling price, when filled, replaces the product price and the discount.
  const sp = selling.trim() ? Number(selling) : null;
  const d = sp !== null ? roundMoney((p.price - (Number.isFinite(sp) ? sp : p.price)) * q) : discount.trim() ? Number(discount) : 0;

  const step = (delta: number) => setQty(String(Math.min(p.stock, Math.max(1, q + delta))));

  const save = () => {
    if (q < 1) return setError('Quantity must be at least 1.');
    if (q > p.stock) return setError(`Only ${p.stock} in stock.`);
    if (sp !== null) {
      if (!Number.isFinite(sp) || sp <= 0) return setError('Enter a valid selling price.');
      if (sp > p.price) return setError(`Selling price can't be above ${formatMoney(p.price)}.`);
      if (sp < lowest - 1e-9)
        return setError(
          cost && lowest === cost
            ? `Selling price can't be below the buying price (${formatMoney(cost)}).`
            : `Selling price can't be below ${formatMoney(lowest)}.`
        );
      return onSave(q, roundMoney((p.price - sp) * q), roundMoney(sp));
    }
    if (!Number.isFinite(d) || d < 0) return setError('Discount must be 0 or more.');
    if (d > max + 1e-9)
      return setError(
        cost && max < lineMaxDiscount(p.price, q, p.discount)
          ? `Discount can be at most ${formatMoney(max)}, or the price goes below the buying price.`
          : `Discount can be at most ${formatMoney(max)}.`
      );
    onSave(q, roundMoney(d));
  };

  return (
    <SheetModal visible title={item.existing ? 'Edit item' : 'Add item'} onClose={onClose}>
      <View style={styles.head}>
        <Text style={styles.name}>{p.name}</Text>
        <Text style={styles.muted}>
          {formatMoney(p.price)} each · {p.stock} in stock
          {p.discount ? ` · max discount ${p.discount}%` : ''}
        </Text>
      </View>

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

      {p.discount ? (
        <>
          <TextField
            label="Discount on this item (₹)"
            value={sp !== null ? '' : discount}
            onChangeText={(t) => setDiscount(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder={sp !== null ? 'Not used: selling price is set' : '0'}
            editable={sp === null}
            hint={
              sp !== null
                ? undefined
                : cost && max < lineMaxDiscount(p.price, q, p.discount)
                  ? `Up to ${formatMoney(max)} (keeps it at or above the buying price).`
                  : `Up to ${formatMoney(max)} (${p.discount}% of ${formatMoney(gross)}).`
            }
          />
          <TextField
            label="Selling price (₹ per item, optional)"
            value={selling}
            onChangeText={(t) => setSelling(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder={`${p.price}`}
            hint={`Leave empty to use ${formatMoney(p.price)}${
              discount.trim() && sp === null ? ' with the discount' : ''
            }. Allowed: ${formatMoney(lowest)} – ${formatMoney(p.price)}.`}
          />
        </>
      ) : (
        <Text style={styles.muted}>No discount allowed on this product.</Text>
      )}

      <View style={styles.sum}>
        {sp !== null && Number.isFinite(sp) ? (
          <Row label={`Selling at ${formatMoney(sp)} × ${q}`} value={d > 0 ? `saves ${formatMoney(d)}` : ''} />
        ) : d > 0 ? (
          <>
            <Row label={`${formatMoney(p.price)} × ${q}`} value={formatMoney(gross)} />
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
        {item.existing ? <Button title="Remove" variant="outline" onPress={onRemove} style={{ flex: 1 }} /> : null}
        <Button title={item.existing ? 'Update' : 'Add to bill'} onPress={save} style={{ flex: 1 }} />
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
  head: { gap: 2 },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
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
