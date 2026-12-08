import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { PhoneField } from '@/components/phone-field';
import { SheetModal } from '@/components/sheet-modal';
import { TextField } from '@/components/text-field';
import { colors, radius, spacing } from '@/constants/theme';
import { isValidPhone, PHONE_ERROR, toPhoneDigits } from '@/lib/phone';
import type { Order, OrderInput } from '@/types/orders';

const MAX = 2000;

type Props = {
  visible: boolean;
  /** Set = edit this order; otherwise a new one. */
  order?: Order | null;
  onClose: () => void;
  onSave: (data: OrderInput) => Promise<void>;
};

// Add / edit an order: what was ordered (plain text), customer info optional.
export function OrderFormModal({ visible, order, onClose, onSave }: Props) {
  const [details, setDetails] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setDetails(order?.details ?? '');
    setName(order?.customerName ?? '');
    setPhone(toPhoneDigits(order?.customerPhone ?? ''));
    setError(null);
  }, [visible, order]);

  const save = async () => {
    if (!details.trim()) return setError('Write what the customer ordered.');
    if (phone && !isValidPhone(phone)) return setError(PHONE_ERROR);
    setSaving(true);
    setError(null);
    try {
      await onSave({ details: details.trim(), customerName: name.trim(), customerPhone: phone });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the order.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal visible={visible} title={order ? 'Edit order' : 'New order'} onClose={() => !saving && onClose()}>
      <View style={{ gap: spacing.xs }}>
        <Text style={styles.label}>Order details</Text>
        <TextInput
          value={details}
          onChangeText={setDetails}
          multiline
          maxLength={MAX}
          placeholder={'One item per line, e.g.\n2 kg rice\n1 box Parle-G\n5 pens'}
          placeholderTextColor={colors.textMuted}
          textAlignVertical="top"
          autoFocus={!order}
          style={styles.area}
          accessibilityLabel="Order details"
        />
        <Text style={styles.count}>
          {details.length}/{MAX}
        </Text>
      </View>

      <Text style={styles.section}>Customer (optional)</Text>
      <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Ramesh Kumar" maxLength={80} />
      <PhoneField label="Phone" value={phone} onChangeText={setPhone} />

      <ErrorBanner message={error} />
      <Button title={order ? 'Save changes' : 'Add order'} onPress={save} loading={saving} />
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  area: {
    minHeight: 140,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  count: { fontSize: 12, color: colors.textMuted, textAlign: 'right' },
  section: { fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase' },
});
