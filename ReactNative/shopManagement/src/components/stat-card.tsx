import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radius, spacing } from "@/constants/theme";

// Square dashboard card: icon, title, big value and a short caption.
export function StatCard({
  icon,
  title,
  value,
  caption,
  accent,
  warn,
  onPress,
}: {
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  title: string;
  value: string;
  caption?: string;
  accent?: boolean;
  warn?: boolean;
  onPress?: () => void;
}) {
  const tint = warn ? colors.danger : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${title}: ${value}`}
      style={({ pressed }) => [
        styles.card,
        accent && styles.cardAccent,
        pressed && { opacity: 0.85 },
      ]}
    >
      <View
        style={[
          styles.iconWrap,
          accent && { backgroundColor: "rgba(255,255,255,0.2)" },
        ]}
      >
        <MaterialCommunityIcons
          name={icon}
          size={22}
          color={accent ? colors.white : tint}
        />
      </View>
      <View style={{ gap: 2 }}>
        <Text
          style={[styles.cardTitle, accent && { color: colors.white }]}
          numberOfLines={2}
        >
          {title}
        </Text>
        <Text
          style={[
            styles.cardValue,
            {
              color: accent ? colors.white : warn ? colors.danger : colors.text,
            },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {value}
        </Text>
        {caption ? (
          <Text
            style={[
              styles.cardCaption,
              accent && { color: "rgba(255,255,255,0.85)" },
            ]}
            numberOfLines={2}
          >
            {caption}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "48%",
    aspectRatio: 1, // square
    justifyContent: "space-between",
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardAccent: { backgroundColor: colors.primary, borderColor: colors.primary },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  cardValue: { fontSize: 24, fontWeight: "700", fontVariant: ["tabular-nums"] },
  cardCaption: { fontSize: 11, color: colors.textMuted },
});
