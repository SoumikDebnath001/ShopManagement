import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius, spacing } from '@/constants/theme';
import type { Role } from '@/types/auth';

const OPTIONS: { role: Role; title: string; caption: string }[] = [
  { role: 'admin', title: 'Admin', caption: 'Manage shop & staff' },
  { role: 'employee', title: 'Employee', caption: 'Your work account' },
];

export default function WelcomeScreen() {
  const choose = (role: Role) => router.push({ pathname: '/login', params: { role } });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Image
          source={require('@/assets/gifs/Dancing_loader.gif')}
          style={styles.hero}
          contentFit="contain"
          autoplay
          accessibilityIgnoresInvertColors
        />
        <Text style={styles.title}>Welcome to Shop</Text>
        <Text style={styles.subtitle}>Choose your designation</Text>

        <View style={styles.row}>
          {OPTIONS.map((o) => (
            <Pressable
              key={o.role}
              accessibilityRole="button"
              accessibilityLabel={`Continue as ${o.title}`}
              onPress={() => choose(o.role)}
              style={({ pressed }) => [styles.box, pressed && styles.boxPressed]}>
              <Text style={styles.boxTitle}>{o.title}</Text>
              <Text style={styles.boxCaption}>{o.caption}</Text>
            </Pressable>
          ))}
        </View>
      </View>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  hero: { width: 220, height: 220, marginBottom: spacing.md },
  title: { fontSize: 28, fontWeight: '700', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: 16, color: colors.textMuted, marginTop: spacing.sm, marginBottom: spacing.xxl },
  row: { flexDirection: 'row', gap: spacing.lg, width: '100%', maxWidth: 420 },
  box: {
    flex: 1,
    aspectRatio: 1, // square
    borderRadius: radius.lg + 4,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.md,
    boxShadow: '0 4px 14px rgba(215, 20, 26, 0.12)',
  },
  boxPressed: { borderColor: colors.primary, transform: [{ scale: 0.97 }] },
  boxTitle: { fontSize: 18, fontWeight: '700', color: colors.primary },
  boxCaption: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
});
