import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { BillItemModal, type ItemEdit } from "@/components/bill-item-modal";
import { BillReceiptModal } from "@/components/bill-receipt-modal";
import {
  CustomItemModal,
  NEW_CUSTOM,
  type CustomEdit,
} from "@/components/custom-item-modal";
import { DueModal } from "@/components/due-modal";
import { PaidModal } from "@/components/paid-modal";
import { ErrorBanner } from "@/components/error-banner";
import { ScannerModal } from "@/components/scanner-modal";
import { colors, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { productLookupApi } from "@/lib/api";
import { formatMoney, lineMaxDiscount, roundMoney } from "@/lib/money";
import type { Bill } from "@/types/bills";
import type { Product } from "@/types/catalog";

// `custom` lines are general items typed at the counter (e.g. Pen ₹5). They use a
// stand-in product (no stock limit, any discount up to the line) and are sent
// as { custom: true, name, price } so nothing is added to the product list.
type BillLine = {
  product: Product;
  qty: number;
  discount: number;
  sellingPrice?: number;
  custom?: boolean;
};

let customSeq = 0;
const customProduct = (name: string, price: number, id?: string) =>
  ({
    _id: id ?? `custom-${Date.now()}-${customSeq++}`,
    name,
    price,
    discount: 100,
    stock: 1_000_000,
  }) as Product;

const MAX_RESULTS = 8;
const normalize = (s: string) => s.trim().toLowerCase();

// Shared by the admin and employee areas, so both always get the same Fast Billing.
export function FastBillingScreen() {
  const { session } = useAuth();
  const api = useMemo(
    () => productLookupApi(session?.role ?? "employee"),
    [session?.role],
  );
  const insets = useSafeAreaInsets();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lines, setLines] = useState<BillLine[]>([]);
  const [paidOpen, setPaidOpen] = useState(false);
  const [receipt, setReceipt] = useState<Bill | null>(null);
  const [dueOpen, setDueOpen] = useState(false);
  const [editing, setEditing] = useState<ItemEdit | null>(null);
  const [customEditing, setCustomEditing] = useState<CustomEdit | null>(null);

  const saveCustom = (c: {
    name: string;
    price: number;
    qty: number;
    discount: number;
  }) => {
    if (!customEditing) return;
    const key = customEditing.key;
    const line: BillLine = {
      product: customProduct(c.name, c.price, key ?? undefined),
      qty: c.qty,
      discount: c.discount,
      custom: true,
    };
    setLines((list) =>
      key
        ? list.map((l) => (l.product._id === key ? line : l))
        : [line, ...list],
    );
    setCustomEditing(null);
  };

  const removeCustom = () => {
    const key = customEditing?.key;
    if (key) setLines((list) => list.filter((l) => l.product._id !== key));
    setCustomEditing(null);
  };

  // All products are loaded once per visit, so searching is instant and offline-friendly.
  const load = useCallback(async () => {
    try {
      const { products } = await api.list();
      setProducts(products);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load products.");
    } finally {
      setLoading(false);
    }
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const results = useMemo(() => {
    const q = normalize(query);
    if (!q) return [];
    return products
      .filter((p) =>
        [p.name, p.sku, p.category?.name, p.subCategory?.name].some((v) =>
          v?.toLowerCase().includes(q),
        ),
      )
      .slice(0, MAX_RESULTS);
  }, [products, query]);

  // Selecting or scanning a product opens the quantity / discount pop-up.
  // If it is already on the bill, the pop-up edits that line.
  const addToBill = (product: Product) => {
    const line = lines.find((l) => l.product._id === product._id);
    if (!line && product.stock < 1) {
      Alert.alert("Out of stock", `“${product.name}” is out of stock.`);
      return;
    }
    setQuery("");
    setEditing(
      line
        ? {
            product: line.product,
            qty: line.qty,
            discount: line.discount,
            sellingPrice: line.sellingPrice,
            existing: true,
          }
        : { product, qty: 1, discount: 0, existing: false },
    );
  };

  const saveItem = (qty: number, discount: number, sellingPrice?: number) => {
    if (!editing) return;
    const { product } = editing;
    const line: BillLine = { product, qty, discount, sellingPrice };
    setLines((list) =>
      list.some((l) => l.product._id === product._id)
        ? list.map((l) => (l.product._id === product._id ? line : l))
        : [line, ...list],
    );
    setEditing(null);
  };

  const removeItem = () => {
    if (!editing) return;
    setLines((list) =>
      list.filter((l) => l.product._id !== editing.product._id),
    );
    setEditing(null);
  };

  // Quick +/- on a bill line; the discount is trimmed if it no longer fits.
  const changeQty = (productId: string, delta: number) =>
    setLines((list) =>
      list.flatMap((l) => {
        if (l.product._id !== productId) return [l];
        const qty = l.qty + delta;
        if (qty <= 0) return [];
        if (qty > l.product.stock) {
          Alert.alert(
            "Not enough stock",
            `Only ${l.product.stock} of “${l.product.name}” in stock.`,
          );
          return [l];
        }
        // A selling price stays per item; a ₹ discount is trimmed if it no longer fits.
        const discount =
          l.sellingPrice !== undefined
            ? roundMoney((l.product.price - l.sellingPrice) * qty)
            : Math.min(
                l.discount,
                lineMaxDiscount(l.product.price, qty, l.product.discount),
              );
        return [{ ...l, qty, discount }];
      }),
    );

  const onScanned = async (code: string) => {
    setScannerOpen(false);
    const key = normalize(code);
    let product =
      products.find((p) => p.sku && normalize(p.sku) === key) ?? null;
    if (!product) {
      try {
        product = await api.findByCode(code); // maybe added since the list was loaded
      } catch (e) {
        Alert.alert(
          "Could not look up the code",
          e instanceof Error ? e.message : "Please try again.",
        );
        return;
      }
    }
    if (product) addToBill(product);
    else Alert.alert("Not found", `No product has the code ${code}.`);
  };

  const clearBill = () =>
    Alert.alert("Clear bill", "Remove all items from this bill?", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: () => setLines([]) },
    ]);

  const itemCount = lines.reduce((n, l) => n + l.qty, 0);
  const subtotal = roundMoney(
    lines.reduce((sum, l) => sum + l.qty * l.product.price, 0),
  );
  const discountTotal = roundMoney(
    lines.reduce((sum, l) => sum + l.discount, 0),
  );
  const total = roundMoney(subtotal - discountTotal);
  const billItems = lines.map((l) =>
    l.custom
      ? {
          custom: true as const,
          name: l.product.name,
          price: l.product.price,
          qty: l.qty,
          ...(l.discount > 0 && { discount: l.discount }),
        }
      : {
          product: l.product._id,
          qty: l.qty,
          ...(l.sellingPrice !== undefined
            ? { sellingPrice: l.sellingPrice }
            : l.discount > 0 && { discount: l.discount }),
        },
  );
  const afterSale = (bill: Bill) => {
    setLines([]);
    load(); // stock went down
    setReceipt(bill);
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <FlatList
        data={lines}
        keyExtractor={(l) => l.product._id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            {/* Search bar and scanner side by side */}
            <View style={styles.searchRow}>
              <View style={styles.searchBox}>
                <MaterialCommunityIcons
                  name="magnify"
                  size={20}
                  color={colors.textMuted}
                />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search product name or code…"
                  placeholderTextColor={colors.textMuted}
                  autoCorrect={false}
                  returnKeyType="search"
                  onSubmitEditing={() => results[0] && addToBill(results[0])}
                  style={styles.searchInput}
                />
                {query ? (
                  <Pressable
                    onPress={() => setQuery("")}
                    hitSlop={8}
                    accessibilityLabel="Clear search"
                  >
                    <MaterialCommunityIcons
                      name="close-circle"
                      size={18}
                      color={colors.textMuted}
                    />
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                onPress={() => setScannerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Scan barcode"
                style={({ pressed }) => [
                  styles.scanButton,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <MaterialCommunityIcons
                  name="barcode-scan"
                  size={26}
                  color={colors.white}
                />
              </Pressable>
            </View>

            {/* General items with no product entry, e.g. Pen ₹5 */}
            <Pressable
              onPress={() => setCustomEditing(NEW_CUSTOM)}
              accessibilityRole="button"
              accessibilityHint="Add an item that is not in your product list"
              style={({ pressed }) => [
                styles.customBtn,
                pressed && { backgroundColor: colors.primarySoft },
              ]}
            >
              <MaterialCommunityIcons
                name="plus"
                size={18}
                color={colors.primary}
              />
              <Text style={styles.customBtnText}>Custom item</Text>
            </Pressable>

            {loading ? <ActivityIndicator color={colors.primary} /> : null}
            <ErrorBanner message={error} />

            {/* Search results */}
            {query.trim() ? (
              <View style={styles.results}>
                {results.length ? (
                  results.map((p) => (
                    <Pressable
                      key={p._id}
                      onPress={() => addToBill(p)}
                      style={({ pressed }) => [
                        styles.result,
                        pressed && { backgroundColor: colors.primarySoft },
                      ]}
                    >
                      <View style={styles.flex}>
                        <Text style={styles.resultName} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text style={styles.resultMeta} numberOfLines={1}>
                          {p.sku ? `${p.sku} · ` : ""}
                          {p.stock} in stock
                        </Text>
                      </View>
                      <Text style={styles.resultPrice}>
                        {formatMoney(p.price)}
                      </Text>
                      <MaterialCommunityIcons
                        name="plus-circle"
                        size={24}
                        color={colors.primary}
                      />
                    </Pressable>
                  ))
                ) : (
                  <Text style={styles.noResults}>
                    No product matches “{query.trim()}”.
                  </Text>
                )}
              </View>
            ) : null}

            {lines.length ? (
              <Text style={styles.section}>Bill items</Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !query.trim() ? (
            <View style={styles.empty}>
              <MaterialCommunityIcons
                name="cart-outline"
                size={40}
                color={colors.border}
              />
              <Text style={styles.emptyText}>
                Search or scan a product to start a bill.
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item: l }) => (
          <View style={styles.line}>
            <Pressable
              style={styles.flex}
              onPress={() =>
                l.custom
                  ? setCustomEditing({
                      key: l.product._id,
                      name: l.product.name,
                      price: l.product.price,
                      qty: l.qty,
                      discount: l.discount,
                    })
                  : setEditing({
                      product: l.product,
                      qty: l.qty,
                      discount: l.discount,
                      sellingPrice: l.sellingPrice,
                      existing: true,
                    })
              }
              accessibilityRole="button"
              accessibilityHint="Change quantity or discount"
            >
              <Text style={styles.lineName} numberOfLines={2}>
                {l.product.name}
                {l.custom ? (
                  <Text style={styles.customTag}> CUSTOM</Text>
                ) : null}
              </Text>
              {l.sellingPrice !== undefined ? (
                <Text style={styles.lineMeta}>
                  <Text style={styles.strike}>
                    {formatMoney(l.product.price)}
                  </Text>{" "}
                  <Text style={styles.lineDiscount}>
                    {formatMoney(l.sellingPrice)} each
                  </Text>
                </Text>
              ) : (
                <>
                  <Text style={styles.lineMeta}>
                    {formatMoney(l.product.price)} each
                  </Text>
                  {l.discount > 0 ? (
                    <Text style={styles.lineDiscount}>
                      − {formatMoney(l.discount)} discount
                    </Text>
                  ) : null}
                </>
              )}
            </Pressable>
            <View style={styles.qty}>
              <QtyButton
                icon={l.qty === 1 ? "trash-can-outline" : "minus"}
                onPress={() => changeQty(l.product._id, -1)}
              />
              <Text style={styles.qtyValue}>{l.qty}</Text>
              <QtyButton
                icon="plus"
                onPress={() => changeQty(l.product._id, 1)}
              />
            </View>
            <Text style={styles.lineTotal}>
              {formatMoney(l.qty * l.product.price - l.discount)}
            </Text>
          </View>
        )}
      />

      {/* Bill summary */}
      {lines.length ? (
        <View
          style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}
        >
          {discountTotal > 0 ? (
            <View style={styles.totalRow}>
              <Text style={styles.lineMeta}>
                Subtotal {formatMoney(subtotal)}
              </Text>
              <Text style={styles.lineDiscount}>
                Discount − {formatMoney(discountTotal)}
              </Text>
            </View>
          ) : null}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>
              {itemCount} item{itemCount === 1 ? "" : "s"}
            </Text>
            <Text style={styles.totalValue}>{formatMoney(total)}</Text>
          </View>
          <View style={styles.actions}>
            <Button
              title="Clear bill"
              variant="outline"
              onPress={clearBill}
              style={styles.flex}
            />
            <Button
              title="Due"
              variant="outline"
              onPress={() => setDueOpen(true)}
              style={styles.flex}
            />
            <Button
              title="Paid"
              onPress={() => setPaidOpen(true)}
              style={styles.flex}
            />
          </View>
        </View>
      ) : null}

      <DueModal
        visible={dueOpen}
        billTotal={total}
        items={billItems}
        onClose={() => setDueOpen(false)}
        onCreated={(_due, _amount, bill) => {
          setDueOpen(false);
          afterSale(bill);
        }}
      />

      <PaidModal
        visible={paidOpen}
        subtotal={subtotal}
        discount={discountTotal}
        items={billItems}
        onClose={() => setPaidOpen(false)}
        onCreated={(bill) => {
          setPaidOpen(false);
          afterSale(bill);
        }}
      />

      <CustomItemModal
        item={customEditing}
        onSave={saveCustom}
        onRemove={removeCustom}
        onClose={() => setCustomEditing(null)}
      />

      <BillItemModal
        item={editing}
        onSave={saveItem}
        onRemove={removeItem}
        onClose={() => setEditing(null)}
      />

      <BillReceiptModal bill={receipt} onClose={() => setReceipt(null)} />

      <ScannerModal
        visible={scannerOpen}
        title="Scan to add"
        onScanned={onScanned}
        onClose={() => setScannerOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

function QtyButton({
  icon,
  onPress,
}: {
  icon: "plus" | "minus" | "trash-can-outline";
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={
        icon === "plus"
          ? "Increase quantity"
          : icon === "minus"
            ? "Decrease quantity"
            : "Remove item"
      }
      style={({ pressed }) => [styles.qtyButton, pressed && { opacity: 0.6 }]}
    >
      <MaterialCommunityIcons
        name={icon}
        size={18}
        color={icon === "trash-can-outline" ? colors.danger : colors.primary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxl },
  header: { gap: spacing.md, marginBottom: spacing.xs },
  searchRow: { flexDirection: "row", gap: spacing.sm },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.text, minHeight: 50 },
  scanButton: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  results: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: "hidden",
  },
  result: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  resultName: { fontSize: 15, fontWeight: "600", color: colors.text },
  resultMeta: { fontSize: 12, color: colors.textMuted },
  resultPrice: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  noResults: {
    padding: spacing.md,
    color: colors.textMuted,
    textAlign: "center",
  },
  section: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  empty: { alignItems: "center", gap: spacing.sm, marginTop: spacing.xxl },
  emptyText: { color: colors.textMuted, fontSize: 15 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  lineName: { fontSize: 15, fontWeight: "600", color: colors.text },
  customTag: { fontSize: 11, fontWeight: "700", color: colors.textMuted },
  customBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.primary,
  },
  customBtnText: { fontSize: 15, fontWeight: "600", color: colors.primary },
  strike: { textDecorationLine: "line-through" },
  lineDiscount: { fontSize: 12, color: "#1E7B34", fontWeight: "600" },
  lineMeta: { fontSize: 12, color: colors.textMuted },
  qty: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  qtyButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyValue: {
    minWidth: 28,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  lineTotal: {
    minWidth: 80,
    textAlign: "right",
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  actions: { flexDirection: "row", gap: spacing.md },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  totalLabel: { fontSize: 15, color: colors.textMuted },
  totalValue: {
    fontSize: 26,
    fontWeight: "700",
    color: colors.primary,
    fontVariant: ["tabular-nums"],
  },
});
