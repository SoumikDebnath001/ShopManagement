import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { ErrorBanner } from "@/components/error-banner";
import { IconButton } from "@/components/icon-button";
import { NameFormModal } from "@/components/name-form-modal";
import { colors, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { catalogApi, catalogFor } from "@/lib/api";
import type { Category, SubCategory } from "@/types/catalog";

// What the single name pop-up is currently doing.
type FormState =
  | { kind: "closed" }
  | { kind: "add-category" }
  | { kind: "edit-category"; category: Category }
  | { kind: "add-sub"; category: Category }
  | { kind: "edit-sub"; category: Category; sub: SubCategory };

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Please try again.";

// Admin: add, rename and delete. Employee: add only (the server enforces this too).
export function CategoriesScreen() {
  const { session } = useAuth();
  const canEdit = session?.role === "admin";
  const api = catalogFor(session?.role ?? "employee");
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<FormState>({ kind: "closed" });

  const load = useCallback(async () => {
    try {
      const { categories } = await api.listCategories();
      setCategories(categories);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const toggle = (id: string) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const closeForm = () => setForm({ kind: "closed" });

  const submitForm = async (name: string) => {
    switch (form.kind) {
      case "add-category": {
        const { category } = await api.createCategory(name);
        setExpanded((s) => new Set(s).add(category._id));
        break;
      }
      case "edit-category":
        await catalogApi.updateCategory(form.category._id, name);
        break;
      case "add-sub":
        await api.createSubCategory(form.category._id, name);
        setExpanded((s) => new Set(s).add(form.category._id));
        break;
      case "edit-sub":
        await catalogApi.updateSubCategory(form.sub._id, name);
        break;
    }
    closeForm();
    await load();
  };

  const confirmDelete = (
    title: string,
    message: string,
    action: () => Promise<unknown>,
  ) =>
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await action();
            await load();
          } catch (e) {
            Alert.alert("Cannot delete", errorText(e));
          }
        },
      },
    ]);

  const formProps = (() => {
    switch (form.kind) {
      case "add-category":
        return {
          title: "Add Category",
          label: "Category name",
          submitLabel: "Create category",
        };
      case "edit-category":
        return {
          title: "Rename Category",
          label: "Category name",
          submitLabel: "Save",
          initialName: form.category.name,
        };
      case "add-sub":
        return {
          title: "Add Sub-category",
          label: "Sub-category name",
          submitLabel: "Create sub-category",
          intro: `Under “${form.category.name}”.`,
        };
      case "edit-sub":
        return {
          title: "Rename Sub-category",
          label: "Sub-category name",
          submitLabel: "Save",
          initialName: form.sub.name,
          intro: `Under “${form.category.name}”.`,
        };
      default:
        return { title: "", label: "Name", submitLabel: "Save" };
    }
  })();

  return (
    <>
      <FlatList
        data={categories}
        keyExtractor={(c) => c._id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.help}>
              Create a category first, then add its sub-categories. Products are
              filed under both.
            </Text>
            <Button
              title="Add category"
              onPress={() => setForm({ kind: "add-category" })}
            />
            <ErrorBanner message={error} />
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator
              color={colors.primary}
              style={{ marginTop: spacing.xl }}
            />
          ) : (
            <Text style={styles.empty}>
              No categories yet. Add your first one above.
            </Text>
          )
        }
        renderItem={({ item: category }) => {
          const open = expanded.has(category._id);
          const subs = category.subCategories;
          return (
            <View style={styles.card}>
              <Pressable
                onPress={() => toggle(category._id)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                style={styles.cardHead}
              >
                <MaterialCommunityIcons
                  name={open ? "chevron-down" : "chevron-right"}
                  size={22}
                  color={colors.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{category.name}</Text>
                  <Text style={styles.meta}>
                    {subs.length} sub-categor{subs.length === 1 ? "y" : "ies"} ·{" "}
                    {category.productCount ?? 0} product(s)
                  </Text>
                </View>
                {canEdit ? (
                  <>
                    <IconButton
                      icon="pencil-outline"
                      label={`Rename ${category.name}`}
                      onPress={() =>
                        setForm({ kind: "edit-category", category })
                      }
                    />
                    <IconButton
                      icon="trash-can-outline"
                      label={`Delete ${category.name}`}
                      danger
                      onPress={() =>
                        confirmDelete(
                          "Delete category",
                          `Delete “${category.name}” and its ${subs.length} sub-categor${subs.length === 1 ? "y" : "ies"}?`,
                          () => catalogApi.deleteCategory(category._id),
                        )
                      }
                    />
                  </>
                ) : null}
              </Pressable>

              {open ? (
                <View style={styles.subs}>
                  {subs.map((sub) => (
                    <View key={sub._id} style={styles.subRow}>
                      <MaterialCommunityIcons
                        name="subdirectory-arrow-right"
                        size={18}
                        color={colors.border}
                      />
                      <Text style={styles.subName}>{sub.name}</Text>
                      <Text style={styles.subCount}>
                        {sub.productCount ?? 0}
                      </Text>
                      {canEdit ? (
                        <>
                          <IconButton
                            icon="pencil-outline"
                            size={18}
                            label={`Rename ${sub.name}`}
                            onPress={() =>
                              setForm({ kind: "edit-sub", category, sub })
                            }
                          />
                          <IconButton
                            icon="trash-can-outline"
                            size={18}
                            danger
                            label={`Delete ${sub.name}`}
                            onPress={() =>
                              confirmDelete(
                                "Delete sub-category",
                                `Delete “${sub.name}”?`,
                                () => catalogApi.deleteSubCategory(sub._id),
                              )
                            }
                          />
                        </>
                      ) : null}
                    </View>
                  ))}
                  <Pressable
                    onPress={() => setForm({ kind: "add-sub", category })}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.addSub,
                      pressed && { opacity: 0.6 },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="plus"
                      size={18}
                      color={colors.primary}
                    />
                    <Text style={styles.addSubText}>Add sub-category</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        }}
      />

      <NameFormModal
        visible={form.kind !== "closed"}
        onClose={closeForm}
        onSubmit={submitForm}
        {...formProps}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  help: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  empty: {
    textAlign: "center",
    color: colors.textMuted,
    marginTop: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: "hidden",
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
  },
  name: { fontSize: 16, fontWeight: "600", color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted },
  subs: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: "#FCFBFA",
  },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    paddingLeft: spacing.lg,
  },
  subName: { flex: 1, fontSize: 15, color: colors.text },
  subCount: {
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
  addSub: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.lg,
  },
  addSubText: { color: colors.primary, fontWeight: "600", fontSize: 14 },
});
