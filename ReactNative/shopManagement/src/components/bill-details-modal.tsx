import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { BillView } from "@/components/bill-view";
import { Button } from "@/components/button";
import { ErrorBanner } from "@/components/error-banner";
import { SheetModal } from "@/components/sheet-modal";
import { TextField } from "@/components/text-field";
import { colors, radius, spacing } from "@/constants/theme";
import { billsApi, billsApiFor } from "@/lib/api";
import { formatMoney, lineMaxDiscount, roundMoney } from "@/lib/money";
import type { Bill } from "@/types/bills";

type Props = {
  billId: string | null;
  onClose: () => void;
  onChanged: () => void;
  /** Employees: view only (their own bills). */
  readOnly?: boolean;
};

// The full bill. Admin: Edit for name, quantities and discounts. Employee: view only.
// A bill still on due can only have its name changed until the due is paid.
export function BillDetailsModal({
  billId,
  onClose,
  onChanged,
  readOnly = false,
}: Props) {
  const viewApi = billsApiFor(readOnly ? "employee" : "admin");
  const [bill, setBill] = useState<Bill | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [disc, setDisc] = useState<Record<string, string>>({});
  const [discAtStart, setDiscAtStart] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBill(null);
    setEditing(false);
    setError(null);
    if (!billId) return;
    let live = true;
    viewApi
      .get(billId)
      .then(({ bill }) => live && setBill(bill))
      .catch(
        (e) =>
          live &&
          setError(e instanceof Error ? e.message : "Could not load the bill."),
      );
    return () => {
      live = false;
    };
  }, [billId]);

  const startEdit = () => {
    if (!bill) return;
    setName(bill.customerName ?? "");
    setQty(
      Object.fromEntries(
        (bill.items ?? []).map((l) => [String(l.product), l.qty]),
      ),
    );
    setDisc(
      Object.fromEntries(
        (bill.items ?? []).map((l) => [
          String(l.product),
          l.discount ? String(l.discount) : "",
        ]),
      ),
    );
    setError(null);
    setEditing(true);
  };

  const onDue = bill?.status === "due";
  const lines = bill?.items ?? [];
  const qtyOf = (id: string, fallback: number) => qty[id] ?? fallback;
  const typedDisc = (id: string) => (disc[id]?.trim() ? Number(disc[id]) : 0);
  const changed = (id: string) => (disc[id] ?? "") !== (discAtStart[id] ?? "");
  // Discount the server will use: the typed one if changed; a selling price
  // recalculated for the new quantity; or the old discount trimmed to fit.
  const discOf = (id: string) => {
    const l = lines.find((x) => String(x.product) === id);
    if (!l || changed(id)) return typedDisc(id);
    const q = qtyOf(id, l.qty);
    if (l.sellingPrice !== undefined && l.sellingPrice !== null)
      return roundMoney((l.price - l.sellingPrice) * q);
    return Math.min(
      typedDisc(id),
      lineMaxDiscount(l.price, q, l.maxDiscountPct),
    );
  };
  const newTotal = roundMoney(
    lines.reduce((s, l) => {
      const id = String(l.product);
      const q = qtyOf(id, l.qty);
      return q
        ? s + l.price * q - (Number.isFinite(discOf(id)) ? discOf(id) : 0)
        : s;
    }, 0),
  );

  const save = async () => {
    if (!bill) return;
    if (!onDue) {
      if (!Object.values(qty).some((q) => q > 0))
        return setError("A bill must keep at least one item.");
      for (const l of lines) {
        const id = String(l.product);
        const q = qtyOf(id, l.qty);
        if (!q) continue;
        const d = discOf(id);
        const max = lineMaxDiscount(l.price, q, l.maxDiscountPct);
        if (!Number.isFinite(d) || d < 0 || d > max + 1e-9)
          return setError(
            `Discount on “${l.name}” can be at most ${formatMoney(max)}.`,
          );
      }
    }
    setSaving(true);
    setError(null);
    try {
      const { bill: updated } = await billsApi.update(bill._id, {
        customerName: name.trim(),
        ...(!onDue && {
          items: Object.entries(qty).map(([product, q]) => ({
            product,
            qty: q,
            discount: q ? roundMoney(discOf(product)) : 0,
          })),
        }),
      });
      setBill(updated);
      setEditing(false);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the bill.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      visible={!!billId}
      title={
        bill
          ? editing
            ? `Edit bill #${bill.number}`
            : `Bill #${bill.number}`
          : "Bill"
      }
      onClose={() => !saving && onClose()}
    >
      {!bill && !error ? <ActivityIndicator color={colors.primary} /> : null}

      {bill && !editing ? (
        <>
          <BillView bill={bill} />
          <ErrorBanner message={error} />
          {readOnly ? null : (
            <Button title="Edit bill" variant="outline" onPress={startEdit} />
          )}
        </>
      ) : null}

      {bill && editing ? (
        <>
          <TextField
            label="Customer name"
            value={name}
            onChangeText={setName}
            placeholder="Leave empty to show “Customer”"
            maxLength={80}
          />
          {onDue ? (
            <Text style={styles.note}>
              This bill is on a pending due, so only the name can change. Items
              and discounts can be edited once the due is fully paid.
            </Text>
          ) : (
            <>
              <Text style={styles.section}>Items</Text>
              {lines.map((l) => {
                const id = String(l.product);
                const q = qtyOf(id, l.qty);
                const max = lineMaxDiscount(l.price, q, l.maxDiscountPct);
                return (
                  <View key={id} style={styles.item}>
                    <View style={styles.line}>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.lineName, q === 0 && styles.removed]}
                        >
                          {l.name}
                        </Text>
                        <Text style={styles.muted}>
                          {formatMoney(l.price)} × {q} ={" "}
                          {formatMoney(l.price * q)}
                        </Text>
                      </View>
                      <Step
                        icon="minus"
                        onPress={() =>
                          setQty((m) => ({ ...m, [id]: Math.max(0, q - 1) }))
                        }
                      />
                      <Text style={styles.qty}>{q}</Text>
                      <Step
                        icon="plus"
                        onPress={() => setQty((m) => ({ ...m, [id]: q + 1 }))}
                      />
                    </View>
                    {q > 0 && max > 0 ? (
                      <View style={styles.discRow}>
                        <Text style={styles.muted}>Discount ₹</Text>
                        <TextInput
                          value={disc[id] ?? ""}
                          onChangeText={(t) =>
                            setDisc((m) => ({
                              ...m,
                              [id]: t.replace(/[^0-9.]/g, ""),
                            }))
                          }
                          keyboardType="decimal-pad"
                          placeholder="0"
                          placeholderTextColor={colors.textMuted}
                          style={styles.discInput}
                          accessibilityLabel={`Discount on ${l.name}`}
                        />
                        <Text style={styles.muted}>
                          up to {formatMoney(max)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
              <Text style={styles.muted}>
                Set a quantity to 0 to remove the item. Stock is adjusted
                automatically.
              </Text>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>New total</Text>
                <Text style={styles.totalValue}>
                  {formatMoney(Math.max(0, newTotal))}
                </Text>
              </View>
            </>
          )}
          <ErrorBanner message={error} />
          <View style={styles.actions}>
            <Button
              title="Cancel"
              variant="outline"
              onPress={() => setEditing(false)}
              style={{ flex: 1 }}
            />
            <Button
              title="Save"
              onPress={save}
              loading={saving}
              style={{ flex: 1 }}
            />
          </View>
        </>
      ) : null}

      {!bill && error ? <ErrorBanner message={error} /> : null}
    </SheetModal>
  );
}

function Step({
  icon,
  onPress,
}: {
  icon: "plus" | "minus";
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={icon === "plus" ? "More" : "Less"}
      style={styles.step}
    >
      <MaterialCommunityIcons name={icon} size={18} color={colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  note: {
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.primarySoft,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  item: { gap: spacing.xs, paddingVertical: spacing.xs },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  discRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  discInput: {
    width: 90,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  lineName: { fontSize: 15, color: colors.text },
  removed: { textDecorationLine: "line-through", color: colors.textMuted },
  muted: { fontSize: 12, color: colors.textMuted },
  qty: {
    minWidth: 28,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  step: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  totalLabel: { fontSize: 15, color: colors.text },
  totalValue: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.primary,
    fontVariant: ["tabular-nums"],
  },
  actions: { flexDirection: "row", gap: spacing.md },
});
