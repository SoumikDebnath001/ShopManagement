import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, radius, spacing } from '@/constants/theme';
import { countWords, MAX_NOTE_WORDS } from '@/lib/words';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
};

// Multiline note box with a live "words used / 500" counter.
export function NoteEditor({ value, onChangeText, placeholder = 'Write a note…', autoFocus }: Props) {
  const words = countWords(value);
  const over = words > MAX_NOTE_WORDS;
  return (
    <View style={styles.wrap}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        multiline
        autoFocus={autoFocus}
        textAlignVertical="top"
        style={[styles.input, over && { borderColor: colors.danger }]}
      />
      <Text style={[styles.counter, over && { color: colors.danger, fontWeight: '600' }]}>
        {words} / {MAX_NOTE_WORDS} words
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  input: {
    minHeight: 110,
    maxHeight: 260,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  counter: { alignSelf: 'flex-end', fontSize: 12, color: colors.textMuted, fontVariant: ['tabular-nums'] },
});
