import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { colors, radius, spacing } from '@/constants/theme';
import { isValidPhone, toPhoneDigits } from '@/lib/phone';

type Props = Omit<TextInputProps, 'value' | 'onChangeText' | 'keyboardType' | 'maxLength'> & {
  label: string;
  value: string;
  onChangeText: (digits: string) => void;
  hint?: string;
};

// Indian mobile number input: fixed +91, digits only, exactly 10.
export function PhoneField({ label, value, onChangeText, hint, editable = true, ...rest }: Props) {
  const full = value.length === 10;
  const invalid = full && !isValidPhone(value);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, invalid && { borderColor: colors.danger }, !editable && { opacity: 0.6 }]}>
        <Text style={styles.prefix}>+91</Text>
        <TextInput
          value={value}
          onChangeText={(t) => onChangeText(toPhoneDigits(t))}
          keyboardType="number-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={10}
          placeholder="10-digit mobile number"
          placeholderTextColor={colors.textMuted}
          editable={editable}
          style={styles.input}
          {...rest}
        />
        <Text style={[styles.count, full && !invalid && { color: '#1E7B34' }]}>{value.length}/10</Text>
      </View>
      {invalid ? (
        <Text style={[styles.hint, { color: colors.danger }]}>Indian mobile numbers start with 6, 7, 8 or 9.</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  box: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  prefix: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    paddingRight: spacing.sm,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  input: { flex: 1, fontSize: 16, color: colors.text, minHeight: 48, letterSpacing: 0.5 },
  count: { fontSize: 12, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  hint: { fontSize: 12, color: colors.textMuted },
});
