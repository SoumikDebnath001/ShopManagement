import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  DrawerContentScrollView,
  DrawerItemList,
  type DrawerContentComponentProps,
} from 'expo-router/drawer';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';

// Side menu: user header, the section list, and Log out pinned to the bottom.
export function AppDrawerContent(props: DrawerContentComponentProps) {
  const { session, signOut, signOutEverywhere } = useAuth();
  const insets = useSafeAreaInsets();

  const confirmLogout = () =>
    Alert.alert('Log out', 'Log out from this device or from every device?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'All devices', style: 'destructive', onPress: () => signOutEverywhere().catch(() => signOut()) },
      { text: 'This device', onPress: () => signOut() },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <DrawerContentScrollView {...props}>
        <View style={styles.header}>
          <Text style={styles.name}>{session?.user.username}</Text>
          <Text style={styles.role}>{session?.role === 'admin' ? 'Admin' : 'Employee'}</Text>
        </View>
        <DrawerItemList {...props} />
      </DrawerContentScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        <Pressable
          onPress={confirmLogout}
          accessibilityRole="button"
          style={({ pressed }) => [styles.logout, pressed && { opacity: 0.8 }]}>
          <MaterialCommunityIcons name="logout" size={20} color={colors.white} />
          <Text style={styles.logoutText}>Log out</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    marginBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
  role: { fontSize: 13, color: colors.textMuted },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  logout: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  logoutText: { color: colors.white, fontSize: 16, fontWeight: '600' },
});
