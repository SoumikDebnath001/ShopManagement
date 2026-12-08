import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { ErrorBanner } from "@/components/error-banner";
import { SheetModal } from "@/components/sheet-modal";
import { TextField } from "@/components/text-field";
import { PhoneField } from "@/components/phone-field";
import { colors, radius, spacing } from "@/constants/theme";
import { vendorsApi } from "@/lib/api";
import { formatDateTime, formatMoney } from "@/lib/money";
import {
  formatPhone,
  isValidPhone,
  PHONE_ERROR,
  toPhoneDigits,
} from "@/lib/phone";
import type { Vendor } from "@/types/vendors";

type Props = {
  vendorId: string | null;
  onClose: () => void;
  onChanged: () => void;
};

// One vendor: what is owed, Add payment / Add due, history, edit and delete.
export function VendorDetailsModal({ vendorId, onClose, onChanged }: Props) {
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"payment" | "due" | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const startEdit = () => {
    if (!vendor) return;
    setName(vendor.name);
    setPhone(toPhoneDigits(vendor.phone ?? ""));
    setMode(null);
    setError(null);
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!vendor) return;
    if (!name.trim()) return setError("Enter the vendor name.");
    if (phone && !isValidPhone(phone)) return setError(PHONE_ERROR);
    setSaving(true);
    setError(null);
    try {
      const { vendor: v } = await vendorsApi.update(vendor._id, {
        name: name.trim(),
        phone: phone || null,
      });
      setVendor(v);
      setEditing(false);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    setVendor(null);
    setMode(null);
    setEditing(false);
    setError(null);
    if (!vendorId) return;
    let live = true;
    vendorsApi
      .get(vendorId)
      .then(({ vendor }) => live && setVendor(vendor))
      .catch(
        (e) =>
          live &&
          setError(
            e instanceof Error ? e.message : "Could not load the vendor.",
          ),
      );
    return () => {
      live = false;
    };
  }, [vendorId]);

  const open = (m: "payment" | "due") => {
    setMode(m);
    setAmount("");
    setNote("");
    setError(null);
  };

  const a = amount.trim() ? Number(amount) : 0;

  const save = async () => {
    if (!vendor || !mode) return;
    if (!Number.isFinite(a) || a <= 0)
      return setError("Enter an amount more than 0.");
    if (mode === "payment" && a > vendor.due + 1e-9)
      return setError(
        `Payment can't be more than the due (${formatMoney(vendor.due)}).`,
      );
    setSaving(true);
    setError(null);
    try {
      const { vendor: v } = await vendorsApi.addTransaction(
        vendor._id,
        mode,
        a,
        note,
      );
      setVendor(v);
      setMode(null);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!vendor) return;
    Alert.alert(
      "Delete vendor?",
      `“${vendor.name}” and all its payment history will be removed for good.${
        vendor.due > 0 ? ` The shop still owes ${formatMoney(vendor.due)}.` : ""
      }`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await vendorsApi.remove(vendor._id);
              onChanged();
              onClose();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not delete.");
            }
          },
        },
      ],
    );
  };

  return (
    <>
      <SheetModal
        visible={!!vendorId}
        title={editing ? "Edit vendor" : (vendor?.name ?? "Vendor")}
        onClose={() => !saving && onClose()}
      >
        {!vendor && !error ? (
          <ActivityIndicator color={colors.primary} />
        ) : null}
        {vendor && editing ? (
          <>
            <TextField
              label="Vendor name"
              value={name}
              onChangeText={setName}
              maxLength={80}
            />
            <PhoneField
              label="Phone (optional)"
              value={phone}
              onChangeText={setPhone}
            />
            <Text style={styles.muted}>
              The due changes only with Add payment or Add due, so every change
              is recorded.
            </Text>
            <ErrorBanner message={error} />
            <View style={styles.row}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => setEditing(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Save changes"
                onPress={saveEdit}
                loading={saving}
                style={{ flex: 1 }}
              />
            </View>
          </>
        ) : null}
        {vendor && !editing ? (
          <>
            <View style={styles.dueBox}>
              <Text style={styles.dueLabel}>Due to vendor</Text>
              <Text
                style={[
                  styles.dueValue,
                  vendor.due === 0 && { color: "#1E7B34" },
                ]}
              >
                {formatMoney(vendor.due)}
              </Text>
              <Text style={styles.muted}>
                {vendor.phone ? formatPhone(vendor.phone) : "No phone number"}
              </Text>
            </View>

            {mode ? (
              <View style={styles.form}>
                <Text style={styles.formTitle}>
                  {mode === "payment" ? "Add payment" : "Add more due"}
                </Text>
                <TextField
                  label="Amount (₹)"
                  value={amount}
                  onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, ""))}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  autoFocus
                  hint={
                    a > 0 && Number.isFinite(a)
                      ? `Due after: ${formatMoney(Math.max(0, vendor.due + (mode === "payment" ? -a : a)))}`
                      : mode === "payment"
                        ? `Up to ${formatMoney(vendor.due)}.`
                        : undefined
                  }
                />
                <TextField
                  label="Note (optional)"
                  value={note}
                  onChangeText={setNote}
                  placeholder={
                    mode === "payment"
                      ? "e.g. Cash, UPI"
                      : "e.g. New stock delivered"
                  }
                  maxLength={200}
                />
                <ErrorBanner message={error} />
                <View style={styles.row}>
                  <Button
                    title="Cancel"
                    variant="outline"
                    onPress={() => setMode(null)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Save"
                    onPress={save}
                    loading={saving}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : (
              <>
                <View style={styles.row}>
                  <Button
                    title="Add payment"
                    onPress={() => open("payment")}
                    disabled={vendor.due === 0}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Add due"
                    variant="outline"
                    onPress={() => open("due")}
                    style={{ flex: 1 }}
                  />
                </View>
                <ErrorBanner message={error} />
              </>
            )}

            <Text style={styles.section}>History</Text>
            {vendor.transactions?.length ? (
              vendor.transactions.map((t) => (
                <View key={t._id} style={styles.tx}>
                  <MaterialCommunityIcons
                    name={
                      t.type === "payment"
                        ? "arrow-up-circle-outline"
                        : "arrow-down-circle-outline"
                    }
                    size={22}
                    color={t.type === "payment" ? "#1E7B34" : colors.danger}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txTitle}>
                      {t.type === "payment" ? "Paid" : "Due added"}
                      {t.note ? ` · ${t.note}` : ""}
                    </Text>
                    <Text style={styles.muted}>
                      {formatDateTime(t.createdAt)} · due after{" "}
                      {formatMoney(t.balanceAfter)}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.txAmount,
                      {
                        color: t.type === "payment" ? "#1E7B34" : colors.danger,
                      },
                    ]}
                  >
                    {t.type === "payment" ? "−" : "+"}
                    {formatMoney(t.amount)}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.muted}>No payments or dues yet.</Text>
            )}

            <View style={[styles.row, { marginTop: spacing.md }]}>
              <Pressable
                onPress={startEdit}
                style={styles.link}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons
                  name="pencil-outline"
                  size={18}
                  color={colors.primary}
                />
                <Text style={styles.linkText}>Edit vendor</Text>
              </Pressable>
              <Pressable
                onPress={remove}
                style={styles.link}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={18}
                  color={colors.danger}
                />
                <Text style={[styles.linkText, { color: colors.danger }]}>
                  Delete vendor
                </Text>
              </Pressable>
            </View>
          </>
        ) : null}
        {!vendor && error ? <ErrorBanner message={error} /> : null}
      </SheetModal>
    </>
  );
}

const styles = StyleSheet.create({
  dueBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
  },
  dueLabel: { fontSize: 14, color: colors.text },
  dueValue: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.primary,
    fontVariant: ["tabular-nums"],
  },
  muted: { fontSize: 12, color: colors.textMuted },
  row: { flexDirection: "row", gap: spacing.md },
  form: {
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  formTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  section: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
    marginTop: spacing.sm,
  },
  tx: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  txTitle: { fontSize: 15, color: colors.text },
  txAmount: { fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  link: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  linkText: { fontSize: 15, fontWeight: "600", color: colors.primary },
});
