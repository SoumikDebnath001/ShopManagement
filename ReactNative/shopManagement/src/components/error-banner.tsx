import { StyleSheet, Text } from 'react-native';

import { colors, radius, spacing } from '@/constants/theme';

export function ErrorBanner({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" style={styles.banner}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  banner: {
    color: colors.danger,
    backgroundColor: colors.primarySoft,
    padding: spacing.md,
    borderRadius: radius.sm,
    fontSize: 14,
  },
});
