import { ScrollView, StyleSheet, Text } from 'react-native';

import { colors, spacing } from '@/constants/theme';

// Placeholder page for a dashboard section. Real content comes later.
// The page title is already in the header, so only a short note is shown.
export function SectionPage({ subtitle = 'This section is coming soon.' }: { title?: string; subtitle?: string }) {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.container}>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.sm },
  subtitle: { fontSize: 15, color: colors.textMuted },
});
