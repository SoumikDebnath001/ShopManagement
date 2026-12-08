import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { ErrorBanner } from "@/components/error-banner";
import { InfoRow } from "@/components/info-row";
import { SheetModal } from "@/components/sheet-modal";
import { LOW_STOCK } from "@/constants/inventory";
import { colors, radius, spacing } from "@/constants/theme";
import { catalogApi } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import type { Product } from "@/types/catalog";

type Props = {
  product: Product | null;
  onClose: () => void;
  onEdit: (product: Product) => void;
  onChanged: (product: Product) => void;
  onDeleted: (id: string) => void;
  /** Employees: view only (no actual price, no edit, delete or stock change). */
  readOnly?: boolean;
};

// Everything about one product, plus quick actions: stock +/−, edit, delete.
export function ProductDetailsModal({
  product,
  onClose,
  onEdit,
  onChanged,
  onDeleted,
  readOnly = false,
}: Props) {
  const [stock, setStock] = useState(0);
  const [busy, setBusy] = useState<"stock" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!product) return;
    setStock(product.stock);
    setError(null);
  }, [product]);

  if (!product)
    return (
      <SheetModal visible={false} title="" onClose={onClose}>
        {null}
      </SheetModal>
    );

  const p = product;
  const stockChanged = stock !== p.stock;
  const profit = p.costPrice !== undefined ? p.price - p.costPrice : undefined;
  const minProfit =
    p.costPrice !== undefined ? p.finalPrice - p.costPrice : undefined;
  const low = p.stock <= LOW_STOCK;

  const saveStock = async () => {
    setBusy("stock");
    setError(null);
    try {
      const { product: updated } = await catalogApi.updateProduct(p._id, {
        stock,
      });
      onChanged(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update stock.");
    } finally {
      setBusy(null);
    }
  };

  const remove = () =>
    Alert.alert(
      "Delete product",
      `Delete “${p.name}”? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setBusy("delete");
            try {
              await catalogApi.deleteProduct(p._id);
              onDeleted(p._id);
            } catch (e) {
              setError(
                e instanceof Error
                  ? e.message
                  : "Could not delete the product.",
              );
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );

  return (
    <SheetModal visible title={p.name} onClose={() => !busy && onClose()}>
      <Text style={styles.path}>
        {p.category?.name} › {p.subCategory?.name}
      </Text>

      {/* Prices */}
      <View style={styles.priceCard}>
        <View style={styles.priceMain}>
          <Text style={styles.sells}>{formatMoney(p.price)}</Text>
          {p.discount ? (
            <Text style={styles.off}>up to {p.discount}% off</Text>
          ) : null}
        </View>
        <Text style={styles.priceCaption}>
          Selling price
          {p.discount
            ? ` · lowest ${formatMoney(p.finalPrice)} with max discount`
            : ""}
        </Text>
      </View>

      <View style={styles.card}>
        <InfoRow label="Selling price" value={formatMoney(p.price)} />
        <InfoRow label="Max discount" value={`${p.discount}%`} />
        <InfoRow label="Lowest price" value={formatMoney(p.finalPrice)} />
        {readOnly ? null : (
          <InfoRow
            label="Actual price"
            value={
              p.costPrice !== undefined && p.costPrice !== null
                ? formatMoney(p.costPrice)
                : "Not set · tap Edit product to add"
            }
          />
        )}
        {profit !== undefined ? (
          <InfoRow
            label={
              profit < 0 ? "Loss at selling price" : "Profit at selling price"
            }
            value={formatMoney(Math.abs(profit))}
          />
        ) : null}
        {minProfit !== undefined && p.discount ? (
          <InfoRow
            label={
              minProfit < 0 ? "Loss at max discount" : "Profit at max discount"
            }
            value={formatMoney(Math.abs(minProfit))}
          />
        ) : null}
        <InfoRow label="Code / barcode" value={p.sku ?? "None"} />
        <InfoRow
          label="Added"
          value={new Date(p.createdAt).toLocaleDateString()}
        />
        <InfoRow
          label="Last updated"
          value={new Date(p.updatedAt).toLocaleString()}
        />
      </View>

      {/* Stock stepper */}
      {readOnly ? (
        <View style={styles.card}>
          <InfoRow
            label="In stock"
            value={`${p.stock}${low ? " · low stock" : ""}`}
          />
        </View>
      ) : (
        <View style={styles.card}>
          <View style={styles.stockHead}>
            <Text style={styles.stockLabel}>Stock</Text>
            {low ? <Text style={styles.lowBadge}>Low stock</Text> : null}
          </View>
          <View style={styles.stepper}>
            <StepButton
              icon="minus"
              label="Decrease stock"
              disabled={stock <= 0}
              onPress={() => setStock((s) => Math.max(0, s - 1))}
            />
            <Text style={styles.stockValue}>{stock}</Text>
            <StepButton
              icon="plus"
              label="Increase stock"
              onPress={() => setStock((s) => s + 1)}
            />
          </View>
          {stockChanged ? (
            <View style={styles.stockActions}>
              <Button
                title="Reset"
                variant="outline"
                onPress={() => setStock(p.stock)}
                style={{ flex: 1 }}
              />
              <Button
                title="Update stock"
                onPress={saveStock}
                loading={busy === "stock"}
                style={{ flex: 2 }}
              />
            </View>
          ) : null}
        </View>
      )}

      <ErrorBanner message={error} />

      {readOnly ? null : (
        <>
          <Button
            title="Edit product"
            onPress={() => onEdit(p)}
            disabled={!!busy}
          />
          <Pressable
            onPress={remove}
            disabled={!!busy}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.delete,
              (pressed || busy) && { opacity: 0.6 },
            ]}
          >
            <MaterialCommunityIcons
              name="trash-can-outline"
              size={18}
              color={colors.danger}
            />
            <Text style={styles.deleteText}>
              {busy === "delete" ? "Deleting…" : "Delete product"}
            </Text>
          </Pressable>
        </>
      )}
    </SheetModal>
  );
}

function StepButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: "plus" | "minus";
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.step,
        (pressed || disabled) && { opacity: 0.5 },
      ]}
    >
      <MaterialCommunityIcons name={icon} size={22} color={colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  path: { fontSize: 14, color: colors.textMuted, marginTop: -spacing.sm },
  priceCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 2,
  },
  priceMain: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  sells: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.primary,
    fontVariant: ["tabular-nums"],
  },
  off: { fontSize: 14, fontWeight: "700", color: "#1E7B34" },
  priceCaption: { fontSize: 13, color: colors.textMuted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  stockHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.sm,
  },
  stockLabel: { fontSize: 15, fontWeight: "600", color: colors.text },
  lowBadge: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.danger,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xl,
    paddingVertical: spacing.md,
  },
  step: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  stockValue: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.text,
    minWidth: 70,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  stockActions: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  delete: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  deleteText: { color: colors.danger, fontWeight: "600", fontSize: 15 },
});
