import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Drawer } from 'expo-router/drawer';
import type { ComponentProps } from 'react';
import { Pressable, type ColorValue } from 'react-native';

import { AppDrawerContent } from '@/components/app-drawer-content';
import { colors, spacing } from '@/constants/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export type DrawerSection = { name: string; title: string; icon: IconName };

// Shared side-menu layout for both admin and employee: dashboard icon at the
// top left, the given sections, and Log out pinned at the bottom.
export function AppDrawer({ sections }: { sections: DrawerSection[] }) {
  return (
    <Drawer
      drawerContent={(props) => <AppDrawerContent {...props} />}
      screenOptions={({ navigation }) => ({
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.background },
        drawerActiveTintColor: colors.primary,
        drawerActiveBackgroundColor: colors.primarySoft,
        drawerInactiveTintColor: colors.text,
        headerLeft: () => (
          <Pressable
            onPress={() => navigation.toggleDrawer()}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            style={{ marginLeft: spacing.lg }}>
            <MaterialCommunityIcons name="view-dashboard" size={26} color={colors.primary} />
          </Pressable>
        ),
      })}>
      {sections.map((s) => (
        <Drawer.Screen
          key={s.name}
          name={s.name}
          options={{
            title: s.title,
            drawerIcon: ({ color, size }: { color: ColorValue; size: number }) => (
              <MaterialCommunityIcons name={s.icon} color={color as string} size={size} />
            ),
          }}
        />
      ))}
    </Drawer>
  );
}
