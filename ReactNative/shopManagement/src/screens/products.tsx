import { useFocusEffect } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { ErrorBanner } from "@/components/error-banner";
import { ScannerModal } from "@/components/scanner-modal";
import { ProductDetailsModal } from "@/components/product-details-modal";
import { ProductFormModal } from "@/components/product-form-modal";
import { LOW_STOCK } from "@/constants/inventory";
import { colors, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { catalogFor } from "@/lib/api";
import type { Category, Product } from "@/types/catalog";

// Admin: add, edit, delete, change stock. Employee: add and view only (no actual price).
export function ProductsScreen() {
  const { session } = useAuth();
  const role = session?.role ?? "employee";
  const canEdit = role === "admin";
  const api = catalogFor(role);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{
    open: boolean;
    product: Product | null;
    code?: string;
  }>({
    open: false,
    product: null,
  });
  const [scannerOpen, setScannerOpen] = useState(false);
  const [details, setDetails] = useState<Product | null>(null);

  // Two pop-ups can't animate at once on iOS, so wait for the first to close.
  const switchModal = (fn: () => void) => setTimeout(fn, 350);

  const replaceProduct = (product: Product) =>
    setProducts((list) =>
      list.map((x) => (x._id === product._id ? product : x)),
    );

  // Products and categories load together: the form needs the categories.
  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([
        api.listProducts(),
        api.listCategories(),
      ]);
      setProducts(p.products);
      setCategories(c.categories);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load products.");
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

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.name, p.sku, p.category?.name, p.subCategory?.name].some((v) =>
        v?.toLowerCase().includes(q),
      ),
    );
  }, [products, query]);

  const canAdd = () => categories.some((c) => c.subCategories.length);

  // Scan → open the product that has this code, or offer to add a new one with it.
  const onScanned = async (code: string) => {
    setScannerOpen(false);
    try {
      const found = await api.findProductByCode(code);
      if (found) {
        Alert.alert(found.name, `Code ${code} belongs to this product.`, [
          { text: "Close", style: "cancel" },
          { text: "Show in list", onPress: () => setQuery(code) },
          { text: "Open", onPress: () => setDetails(found) },
        ]);
      } else {
        Alert.alert("New code", `No product has the code ${code} yet.`, [
          { text: "Cancel", style: "cancel" },
          { text: "Add product", onPress: () => openAdd(code) },
        ]);
      }
    } catch (e) {
      Alert.alert(
        "Could not look up the code",
        e instanceof Error ? e.message : "Please try again.",
      );
    }
  };

  const openAdd = (code?: string) => {
    if (!canAdd()) {
      Alert.alert(
        "Create a category first",
        "Every product needs a category and a sub-category. Add them in the Category section, then come back.",
      );
      return;
    }
    setForm({ open: true, product: null, code });
  };

  return (
    <>
      <FlatList
        // Long lists: draw only what is on screen (keeps scrolling smooth with 1000 rows).
        initialNumToRender={15}
        maxToRenderPerBatch={20}
        windowSize={7}
        removeClippedSubviews
        data={visible}
        keyExtractor={(p) => p._id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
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
            <Button title="Add product" onPress={() => openAdd()} />
            <View style={styles.searchRow}>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search by name, code or category…"
                placeholderTextColor={colors.textMuted}
                style={styles.search}
                autoCorrect={false}
              />
              <Pressable
                onPress={() => setScannerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Scan barcode"
                style={({ pressed }) => [
                  styles.scanButton,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <MaterialCommunityIcons
                  name="barcode-scan"
                  size={24}
                  color={colors.white}
                />
              </Pressable>
            </View>
            <ErrorBanner message={error} />
            {products.length ? (
              <Text style={styles.section}>
                {visible.length} of {products.length} product(s)
              </Text>
            ) : null}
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
              {products.length
                ? "No products match your search."
                : "No products yet. Tap “Add product”."}
            </Text>
          )
        }
        renderItem={({ item: p }) => (
          <Pressable
            onPress={() => setDetails(p)}
            accessibilityRole="button"
            accessibilityHint="Opens product details"
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: colors.primarySoft },
            ]}
          >
            <Text style={styles.rowName} numberOfLines={1}>
              {p.name}
            </Text>
            <Text
              style={[styles.stock, p.stock <= LOW_STOCK && styles.stockLow]}
              accessibilityLabel={`${p.stock} in stock${p.stock <= LOW_STOCK ? ", low stock" : ""}`}
            >
              {p.stock} in stock
            </Text>
            <MaterialCommunityIcons
              name="chevron-right"
              size={22}
              color={colors.textMuted}
            />
          </Pressable>
        )}
      />

      <ProductFormModal
        visible={form.open}
        product={form.product}
        initialCode={form.code}
        categories={categories}
        role={role}
        onClose={() => setForm({ open: false, product: null })}
        onSaved={(product, created) => {
          setForm({ open: false, product: null });
          if (created) {
            setProducts((list) => [product, ...list]);
            Alert.alert(
              "Product added",
              `${product.name} is now in your products.`,
            );
          } else {
            replaceProduct(product);
            switchModal(() => setDetails(product)); // back to the details of the edited product
          }
        }}
      />

      <ProductDetailsModal
        product={details}
        readOnly={!canEdit}
        onClose={() => setDetails(null)}
        onEdit={(product) => {
          setDetails(null);
          switchModal(() => setForm({ open: true, product }));
        }}
        onChanged={(product) => {
          replaceProduct(product);
          setDetails(product);
        }}
        onDeleted={(id) => {
          setDetails(null);
          setProducts((list) => list.filter((x) => x._id !== id));
        }}
      />

      <ScannerModal
        visible={scannerOpen}
        onScanned={onScanned}
        onClose={() => setScannerOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.sm },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  searchRow: { flexDirection: "row", gap: spacing.sm },
  scanButton: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  search: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  section: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  empty: {
    textAlign: "center",
    color: colors.textMuted,
    marginTop: spacing.xl,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  rowName: { flex: 1, fontSize: 16, fontWeight: "500", color: colors.text },
  stock: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textMuted,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    overflow: "hidden",
    fontVariant: ["tabular-nums"],
  },
  stockLow: { color: colors.danger, backgroundColor: colors.primarySoft },
});
