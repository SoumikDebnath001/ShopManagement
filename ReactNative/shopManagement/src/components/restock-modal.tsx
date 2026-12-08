import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { SheetModal } from '@/components/sheet-modal';
import { TextField } from '@/components/text-field';
import { colors, radius, spacing } from '@/constants/theme';

export type RestockTarget = { _id: string; name: string; stock: number };

type Props = {
  product: RestockTarget | null;
  onSave: (qty: number, note: string) => Promise<void>;
  onClose: () => void;
};

// "How many arrived?" for one product. Stock only goes up here.
export function RestockModal({ product, onSave, onClose }: Props) {
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!product) return;
    setQty('');
    setNote('');
    setError(null);
  }, [product]);

  const q = Number.parseInt(qty, 10) || 0;
  const step = (d: number) => setQty(String(Math.max(1, q + d)));

  const save = async () => {
    if (q < 1) return setError('Enter how many arrived.');
    setSaving(true);
    setError(null);
    try {
      await onSave(q, note);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add stock.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal visible={!!product} title="Add stock" onClose={() => !saving && onClose()}>
      {product ? (
        <View style={{ gap: 2 }}>
          <Text style={styles.name}>{product.name}</Text>
          <Text style={[styles.muted, product.stock === 0 && { color: colors.danger }]}>
            {product.stock === 0 ? 'Out of stock' : `${product.stock} in stock now`}
          </Text>
        </View>
      ) : null}

      <Text style={styles.label}>Quantity arrived</Text>
      <View style={styles.qtyRow}>
        <Pressable onPress={() => step(-1)} style={styles.step} accessibilityRole="button" accessibilityLabel="Less">
          <MaterialCommunityIcons name="minus" size={22} color={colors.primary} />
        </Pressable>
        <TextInput
          value={qty}
          onChangeText={(t) => setQty(t.replace(/[^0-9]/g, '').slice(0, 6))}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          autoFocus
          style={styles.qtyInput}
          accessibilityLabel="Quantity arrived"
        />
        <Pressable onPress={() => step(1)} style={styles.step} accessibilityRole="button" accessibilityLabel="More">
          <MaterialCommunityIcons name="plus" size={22} color={colors.primary} />
        </Pressable>
      </View>
      {product && q > 0 ? <Text style={styles.after}>Stock after: {product.stock + q}</Text> : null}

      <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. From supplier" maxLength={200} />

      <ErrorBanner message={error} />
      <Button title="Add stock" onPress={save} loading={saving} />
    </SheetModal>
  );
}

const styles = StyleSheet.create({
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
  after: { fontSize: 14, fontWeight: '600', color: '#1E7B34', marginTop: -spacing.sm },
});
