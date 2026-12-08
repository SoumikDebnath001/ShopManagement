import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { BarcodeScanner } from "@/components/barcode-scanner";
import { Button } from "@/components/button";
import { ErrorBanner } from "@/components/error-banner";
import { SelectField } from "@/components/select-field";
import { SheetModal } from "@/components/sheet-modal";
import { TextField } from "@/components/text-field";
import { colors, radius, spacing } from "@/constants/theme";
import { catalogApi, catalogFor } from "@/lib/api";
import type { Role } from "@/types/auth";
import { formatMoney } from "@/lib/money";
import type { Category, Product, ProductInput } from "@/types/catalog";

type Form = {
  name: string;
  category: string | null;
  subCategory: string | null;
  sku: string;
  price: string;
  discount: string;
  costPrice: string;
  stock: string;
};

const EMPTY: Form = {
  name: "",
  category: null,
  subCategory: null,
  sku: "",
  price: "",
  discount: "",
  costPrice: "",
  stock: "",
};

const fromProduct = (p: Product): Form => ({
  name: p.name,
  category: p.category?._id ?? null,
  subCategory: p.subCategory?._id ?? null,
  sku: p.sku ?? "",
  price: String(p.price),
  discount: p.discount ? String(p.discount) : "",
  costPrice: p.costPrice !== undefined ? String(p.costPrice) : "",
  stock: String(p.stock ?? 0),
});

// Same rule as the backend: any visible characters, no spaces, max 64.
const CODE = /^[\x21-\x7E]{1,64}$/;
const normalizeCode = (s: string) => s.trim().toUpperCase();

type CodeStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "free" }
  | { state: "taken"; productName: string }
  | { state: "error" };

const num = (s: string) =>
  s.trim() === "" ? NaN : Number(s.replace(",", "."));

// Checks the form and turns it into the API payload, or returns an error message.
function toInput(f: Form, withCost: boolean): ProductInput | string {
  if (!f.name.trim()) return "Product name is required.";
  if (!f.category) return "Select a category.";
  if (!f.subCategory) return "Select a sub-category.";
  if (f.sku.trim() && !CODE.test(f.sku.trim()))
    return "Code must be 1-64 characters with no spaces.";
  const price = num(f.price);
  if (!Number.isFinite(price) || price < 0)
    return "Enter a valid selling price.";
  const discount = f.discount.trim() ? num(f.discount) : 0;
  if (!Number.isFinite(discount) || discount < 0 || discount > 100)
    return "Max discount must be between 0 and 100 %.";
  const costPrice = withCost ? num(f.costPrice) : 0;
  if (withCost && (!Number.isFinite(costPrice) || costPrice < 0))
    return "Enter a valid actual price.";
  const stock = f.stock.trim() ? num(f.stock) : 0;
  if (!Number.isInteger(stock) || stock < 0)
    return "Stock must be a whole number (0 or more).";
  return {
    name: f.name.trim(),
    category: f.category,
    subCategory: f.subCategory,
    sku: f.sku.trim() || null,
    price,
    discount,
    ...(withCost && { costPrice }),
    stock,
  } as ProductInput;
}

type Props = {
  visible: boolean;
  categories: Category[];
  /** Pass a product to edit it; leave out to add a new one. */
  product?: Product | null;
  /** Pre-fill the code, e.g. after scanning a barcode that no product has yet. */
  initialCode?: string;
  onClose: () => void;
  onSaved: (product: Product, created: boolean) => void;
  /** Employees add products without the actual price. Default: admin. */
  role?: Role;
};

export function ProductFormModal({
  visible,
  categories,
  product,
  initialCode,
  onClose,
  onSaved,
  role = "admin",
}: Props) {
  const isAdmin = role === "admin";
  const api = catalogFor(role);
  const editing = Boolean(product);
  const [form, setForm] = useState<Form>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [codeStatus, setCodeStatus] = useState<CodeStatus>({ state: "idle" });

  useEffect(() => {
    if (!visible) {
      setScanning(false);
      return;
    }
    setForm(
      product ? fromProduct(product) : { ...EMPTY, sku: initialCode ?? "" },
    );
    setError(null);
  }, [visible, product, initialCode]);

  // Live duplicate check: ask the server whether another product already has this code.
  useEffect(() => {
    const code = normalizeCode(form.sku);
    if (
      !visible ||
      !code ||
      !CODE.test(code) ||
      code === normalizeCode(product?.sku ?? "")
    ) {
      setCodeStatus({ state: "idle" });
      return;
    }
    setCodeStatus({ state: "checking" });
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const owner = await api.findProductByCode(code);
        if (cancelled) return;
        setCodeStatus(
          owner && owner._id !== product?._id
            ? { state: "taken", productName: owner.name }
            : { state: "free" },
        );
      } catch {
        if (!cancelled) setCodeStatus({ state: "error" });
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.sku, visible, product]);

  const set = (key: keyof Form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const categoryOptions = useMemo(
    () => categories.map((c) => ({ value: c._id, label: c.name })),
    [categories],
  );
  const subOptions = useMemo(
    () =>
      (
        categories.find((c) => c._id === form.category)?.subCategories ?? []
      ).map((s) => ({
        value: s._id,
        label: s.name,
      })),
    [categories, form.category],
  );

  // Live preview: profit at the selling price and at the lowest price (max discount).
  const price = num(form.price);
  const discount = form.discount.trim() ? num(form.discount) : 0;
  const cost = num(form.costPrice);
  const finalPrice =
    Number.isFinite(price) && Number.isFinite(discount)
      ? price * (1 - discount / 100)
      : NaN;
  const profit =
    Number.isFinite(price) && Number.isFinite(cost) ? price - cost : NaN;
  const minProfit =
    Number.isFinite(finalPrice) && Number.isFinite(cost)
      ? finalPrice - cost
      : NaN;

  const save = async () => {
    const input = toInput(form, isAdmin);
    if (typeof input === "string") return setError(input);
    if (codeStatus.state === "taken") {
      return setError(
        `This code is already used by “${codeStatus.productName}”. Use a different code.`,
      );
    }
    setError(null);
    setSaving(true);
    try {
      if (product) {
        const { product: updated } = await catalogApi.updateProduct(
          product._id,
          input,
        );
        onSaved(updated, false);
      } else {
        const { product: created } = await api.createProduct(input);
        onSaved(created, true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the product.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      visible={visible}
      title={editing ? "Edit Product" : "Add Product"}
      onClose={() => !saving && onClose()}
    >
      <TextField
        label="1. Product name"
        value={form.name}
        onChangeText={set("name")}
        placeholder="e.g. Basmati Rice 1kg"
        maxLength={120}
      />

      <SelectField
        label="2. Category"
        placeholder="Select a category"
        options={categoryOptions}
        value={form.category}
        onChange={(v) =>
          setForm((f) => ({
            ...f,
            category: v,
            subCategory: f.category === v ? f.subCategory : null,
          }))
        }
        emptyText="No categories yet. Create one in the Category section."
      />

      <SelectField
        label="3. Sub-category"
        placeholder="Select a sub-category"
        options={subOptions}
        value={form.subCategory}
        onChange={(v) => setForm((f) => ({ ...f, subCategory: v }))}
        disabled={!form.category}
        disabledHint="Choose a category first."
        emptyText="This category has no sub-categories yet. Add one in the Category section."
      />

      <View style={styles.codeBlock}>
        <View style={styles.codeRow}>
          <View style={{ flex: 1 }}>
            <TextField
              label="4. Unique code / barcode (optional)"
              value={form.sku}
              onChangeText={set("sku")}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="Scan or type a code"
              maxLength={64}
            />
          </View>
          <Pressable
            onPress={() => setScanning((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={scanning ? "Stop scanning" : "Scan barcode"}
            style={({ pressed }) => [
              styles.scanButton,
              scanning && styles.scanButtonActive,
              pressed && { opacity: 0.7 },
            ]}
          >
            <MaterialCommunityIcons
              name="barcode-scan"
              size={24}
              color={scanning ? colors.white : colors.primary}
            />
          </Pressable>
        </View>

        {scanning ? (
          <BarcodeScanner
            height={260}
            onCancel={() => setScanning(false)}
            onScanned={(code) => {
              setScanning(false);
              setForm((f) => ({ ...f, sku: code }));
            }}
          />
        ) : null}

        <CodeStatusLine status={codeStatus} />
      </View>

      <View style={styles.row}>
        <View style={styles.col}>
          <TextField
            label="5. Selling price (₹)"
            value={form.price}
            onChangeText={set("price")}
            keyboardType="decimal-pad"
            placeholder="0.00"
          />
        </View>
        <View style={styles.col}>
          <TextField
            label="6. Max discount (%)"
            value={form.discount}
            onChangeText={set("discount")}
            keyboardType="decimal-pad"
            placeholder="0"
          />
        </View>
      </View>

      {isAdmin ? (
        <TextField
          label="7. Actual price (₹)"
          value={form.costPrice}
          onChangeText={set("costPrice")}
          keyboardType="decimal-pad"
          placeholder="What the shop paid"
          hint="Only the admin can see this. Employees never see it."
        />
      ) : null}

      <TextField
        label={isAdmin ? "8. Stock" : "7. Stock"}
        value={form.stock}
        onChangeText={set("stock")}
        keyboardType="number-pad"
        placeholder="0"
      />

      {Number.isFinite(finalPrice) ? (
        <View style={styles.preview}>
          {discount > 0 ? (
            <Text style={styles.previewText}>
              Lowest price with max discount:{" "}
              <Text style={styles.previewStrong}>
                {formatMoney(finalPrice)}
              </Text>
            </Text>
          ) : null}
          {Number.isFinite(profit) ? (
            <Text
              style={[
                styles.previewText,
                profit < 0 && { color: colors.danger },
              ]}
            >
              {profit < 0 ? "Loss" : "Profit"} at selling price:{" "}
              {formatMoney(Math.abs(profit))}
            </Text>
          ) : null}
          {discount > 0 && Number.isFinite(minProfit) ? (
            <Text
              style={[
                styles.previewText,
                minProfit < 0 && { color: colors.danger },
              ]}
            >
              {minProfit < 0 ? "Loss" : "Profit"} at max discount:{" "}
              {formatMoney(Math.abs(minProfit))}
            </Text>
          ) : null}
        </View>
      ) : null}

      <ErrorBanner message={error} />
      <Button
        title={editing ? "Save changes" : "Add product"}
        onPress={save}
        loading={saving}
      />
    </SheetModal>
  );
}

function CodeStatusLine({ status }: { status: CodeStatus }) {
  switch (status.state) {
    case "checking":
      return (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color={colors.textMuted} />
          <Text style={styles.statusMuted}>Checking code…</Text>
        </View>
      );
    case "free":
      return (
        <View style={styles.statusRow}>
          <MaterialCommunityIcons
            name="check-circle"
            size={16}
            color="#1E7B34"
          />
          <Text style={[styles.statusText, { color: "#1E7B34" }]}>
            Code is free to use.
          </Text>
        </View>
      );
    case "taken":
      return (
        <View style={styles.statusRow}>
          <MaterialCommunityIcons
            name="alert-circle"
            size={16}
            color={colors.danger}
          />
          <Text style={[styles.statusText, { color: colors.danger }]}>
            Already used by “{status.productName}”.
          </Text>
        </View>
      );
    case "error":
      return (
        <Text style={styles.statusMuted}>
          Could not check the code right now. It is checked again on save.
        </Text>
      );
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  codeBlock: { gap: spacing.sm },
  codeRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
  scanButton: {
    width: 50,
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  scanButtonActive: { backgroundColor: colors.primary },
  statusRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  statusText: { fontSize: 13, fontWeight: "600" },
  statusMuted: { fontSize: 13, color: colors.textMuted },
  row: { flexDirection: "row", gap: spacing.md },
  col: { flex: 1 },
  preview: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
  },
  previewText: { fontSize: 14, color: colors.text },
  previewStrong: { fontWeight: "700", color: colors.primary },
});
