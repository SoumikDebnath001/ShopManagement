import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { TextField } from '@/components/text-field';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import type { Role } from '@/types/auth';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const params = useLocalSearchParams<{ role?: string }>();
  const role: Role = params.role === 'admin' ? 'admin' : 'employee';
  const roleLabel = role === 'admin' ? 'Admin' : 'Employee';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async () => {
    if (!username.trim() || !password) {
      setError('Enter your username and password.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await signIn(role, username.trim(), password);
      // The root navigator switches to the right area once the session is set.
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Image source={require('@/assets/gifs/cat_Loader.gif')} style={styles.logo} contentFit="contain" autoplay />
            <Text style={styles.title}>Shop Management</Text>
            <Text style={styles.subtitle}>Sign in to continue</Text>
          </View>

          <View style={styles.roleRow}>
            <Text style={styles.roleChip}>{roleLabel} login</Text>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}>
              <Text style={styles.change}>Change</Text>
            </Pressable>
          </View>

          <View style={styles.form}>
            <TextField
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              textContentType="username"
              returnKeyType="next"
              placeholder="Your username"
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={onSubmit}
              placeholder="Your password"
            />
            <ErrorBanner message={error} />
            <Button
              title={`Sign in as ${roleLabel}`}
              onPress={onSubmit}
              loading={submitting}
            />
            {role === 'employee' ? (
              <Text style={styles.note}>Employee accounts are created by the shop admin.</Text>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.xl },
  header: { alignItems: 'center', gap: spacing.sm },
  logo: { width: 140, height: 140, marginBottom: spacing.sm },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 15, color: colors.textMuted },
  roleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roleChip: {
    backgroundColor: colors.primarySoft,
    color: colors.primary,
    fontWeight: '700',
    fontSize: 15,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  change: { color: colors.primary, fontSize: 15, fontWeight: '600' },
  form: { gap: spacing.lg },
  note: { textAlign: 'center', color: colors.textMuted, fontSize: 13 },
});
