import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { colors, spacing } from '@/constants/theme';

type Props = {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
  size?: number;
};

// Small round-tap icon used for row actions (edit, delete, pin…).
export function IconButton({ icon, label, onPress, danger, disabled, size = 20 }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, (pressed || disabled) && { opacity: 0.5 }]}>
      <MaterialCommunityIcons name={icon} size={size} color={danger ? colors.danger : colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({ button: { padding: spacing.xs } });
