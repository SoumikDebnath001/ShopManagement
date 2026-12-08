import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { ErrorBanner } from "@/components/error-banner";
import { InfoRow } from "@/components/info-row";
import { PhoneField } from "@/components/phone-field";
import { SheetModal } from "@/components/sheet-modal";
import { TextField } from "@/components/text-field";
import { colors, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { duesApiFor } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import {
  formatPhone,
  isValidPhone,
  PHONE_ERROR,
  toPhoneDigits,
} from "@/lib/phone";
import type { Due } from "@/types/dues";

const who = (a: { username?: string; role: string }) =>
  `${a.username ?? "Unknown"} (${a.role === "admin" ? "Admin" : "Employee"})`;

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

type Props = {
  dueId: string | null;
  onClose: () => void;
  /** Called after a payment or customer edit, so the list can refresh. */
  onChanged: () => void;
};

// One due in full: customer, bills added, payments, and actions.
// Dues can be updated (payments, customer details) but never deleted.
export function DueDetailsModal({ dueId, onClose, onChanged }: Props) {
  const { session } = useAuth();
  const duesApi = useMemo(
    () => duesApiFor(session?.role ?? "employee"),
    [session?.role],
  );
  const [due, setDue] = useState<Due | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [paying, setPaying] = useState(false);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [savingCustomer, setSavingCustomer] = useState(false);

  useEffect(() => {
    if (!dueId) return;
    setDue(null);
    setError(null);
    setAmount("");
    setNote("");
    setEditing(false);
    setLoading(true);
    duesApi
      .get(dueId)
      .then(({ due }) => setDue(due))
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Could not load the due."),
      )
      .finally(() => setLoading(false));
  }, [dueId, duesApi]);

  const pay = async (value: number) => {
    if (!due) return;
    if (!Number.isFinite(value) || value <= 0)
      return setError("Enter an amount greater than 0.");
    if (value > due.balance)
      return setError(
        `Amount is more than the balance (${formatMoney(due.balance)}).`,
      );
    setError(null);
    setPaying(true);
    try {
      const res = await duesApi.addPayment(
        due._id,
        value,
        note.trim() || undefined,
      );
      setDue(res.due);
      setAmount("");
      setNote("");
      onChanged();
      if (res.due.status === "cleared") {
        Alert.alert(
          "Fully paid",
          `${res.due.customer.name}'s due is cleared and moved to History.`,
        );
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not record the payment.",
      );
    } finally {
      setPaying(false);
    }
  };

  const payFull = () =>
    due &&
    Alert.alert(
      "Mark fully paid",
      `Record a payment of ${formatMoney(due.balance)} from ${due.customer.name}?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Yes, fully paid", onPress: () => pay(due.balance) },
      ],
    );

  const startEdit = () => {
    if (!due) return;
    setName(due.customer.name);
    setPhone(toPhoneDigits(due.customer.phone ?? ""));
    setEditing(true);
  };

  const saveCustomer = async () => {
    if (!due) return;
    if (!name.trim()) return setError("Customer name is required.");
    if (phone && !isValidPhone(phone)) return setError(PHONE_ERROR);
    setError(null);
    setSavingCustomer(true);
    try {
      const { customer } = await duesApi.updateCustomer(due.customer._id, {
        name: name.trim(),
        phone: phone || null,
      });
      setDue({ ...due, customer });
      setEditing(false);
      onChanged();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not update the customer.",
      );
    } finally {
      setSavingCustomer(false);
    }
  };

  const open = due?.status === "open";

  return (
    <SheetModal
      visible={!!dueId}
      title={due?.customer.name ?? "Due"}
      onClose={() => !paying && !savingCustomer && onClose()}
    >
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      <ErrorBanner message={error} />

      {due ? (
        <>
          {/* Balance */}
          <View style={[styles.balanceBox, !open && styles.balanceCleared]}>
            <Text style={styles.balanceLabel}>
              {open ? "Balance due" : "Fully paid"}
            </Text>
            <Text style={[styles.balance, !open && { color: "#1E7B34" }]}>
              {formatMoney(open ? due.balance : due.total)}
            </Text>
            <Text style={styles.balanceMeta}>
              Total {formatMoney(due.total)} · Paid {formatMoney(due.paid)}
              {due.clearedAt ? ` · Cleared ${when(due.clearedAt)}` : ""}
            </Text>
          </View>

          {/* Who did what: every due added and every payment received, newest first */}
          <Text style={styles.section}>Due history</Text>
          <View style={styles.card}>
            {[
              ...(due.entries ?? []).map((e) => ({
                kind: "due" as const,
                id: e._id,
                at: e.createdAt,
                amount: e.amount,
                by: e.by,
                note: e.note,
                bill: e.billNumber,
              })),
              ...(due.payments ?? []).map((p) => ({
                kind: "paid" as const,
                id: p._id,
                at: p.createdAt,
                amount: p.amount,
                by: p.by,
                note: p.note,
                bill: undefined,
              })),
            ]
              .sort((a, b) => b.at.localeCompare(a.at))
              .map((ev) => (
                <View key={ev.id} style={styles.event}>
                  <MaterialCommunityIcons
                    name={
                      ev.kind === "due"
                        ? "arrow-down-circle-outline"
                        : "arrow-up-circle-outline"
                    }
                    size={22}
                    color={ev.kind === "due" ? colors.danger : "#1E7B34"}
                  />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={styles.eventTitle}>
                      {ev.kind === "due" ? "Due created" : "Payment received"}
                      {ev.bill ? ` · Bill #${ev.bill}` : ""}
                    </Text>
                    <Text style={styles.eventWho}>
                      {ev.kind === "due" ? "Created by " : "Received by "}
                      {who(ev.by)}
                    </Text>
                    <Text style={styles.entryMeta}>
                      {when(ev.at)}
                      {ev.note ? ` · ${ev.note}` : ""}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.eventAmount,
                      { color: ev.kind === "due" ? colors.danger : "#1E7B34" },
                    ]}
                  >
                    {ev.kind === "due" ? "+" : "−"}
                    {formatMoney(ev.amount)}
                  </Text>
                </View>
              ))}
            {due.clearedAt ? (
              <View style={styles.event}>
                <MaterialCommunityIcons
                  name="check-circle-outline"
                  size={22}
                  color="#1E7B34"
                />
                <Text style={[styles.eventTitle, { flex: 1 }]}>
                  Fully paid on {when(due.clearedAt)}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Customer */}
          <View style={styles.card}>
            {editing ? (
              <View style={styles.editBox}>
                <TextField
                  label="Customer name"
                  value={name}
                  onChangeText={setName}
                  maxLength={80}
                />
                <PhoneField
                  label="Phone (optional)"
                  value={phone}
                  onChangeText={setPhone}
                />
                <View style={styles.row}>
                  <Button
                    title="Cancel"
                    variant="outline"
                    onPress={() => setEditing(false)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Save"
                    onPress={saveCustomer}
                    loading={savingCustomer}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : (
              <>
                <InfoRow label="Customer" value={due.customer.name} />
                <InfoRow
                  label="Phone"
                  value={
                    due.customer.phone
                      ? formatPhone(due.customer.phone)
                      : "Not given"
                  }
                />
                <Text
                  style={styles.link}
                  onPress={startEdit}
                  accessibilityRole="button"
                >
                  Edit customer details
                </Text>
              </>
            )}
          </View>

          {/* Record payment (open dues only) */}
          {open ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Record a payment</Text>
              <View style={styles.payBox}>
                <TextField
                  label="Amount received (₹)"
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  placeholder={String(due.balance)}
                />
                <TextField
                  label="Note (optional)"
                  value={note}
                  onChangeText={setNote}
                  maxLength={200}
                  placeholder="e.g. cash, UPI"
                />
                <View style={styles.row}>
                  <Button
                    title="Add payment"
                    variant="outline"
                    onPress={() => pay(Number(amount.replace(",", ".")))}
                    loading={paying}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Fully paid"
                    onPress={payFull}
                    disabled={paying}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            </View>
          ) : null}

          {/* Bills added */}
          <Text style={styles.section}>
            Bills on this due ({due.entries?.length ?? 0})
          </Text>
          {due.entries?.map((e) => (
            <View key={e._id} style={styles.card}>
              <View style={styles.entryHead}>
                <Text style={styles.entryAmount}>{formatMoney(e.amount)}</Text>
                <Text style={styles.entryMeta}>
                  {e.billNumber ? `Bill #${e.billNumber} · ` : ""}Created by{" "}
                  {who(e.by)} · {when(e.createdAt)}
                </Text>
              </View>
              {e.items.map((it, i) => (
                <View key={i} style={styles.item}>
                  <Text style={styles.itemName} numberOfLines={1}>
                    {it.qty} × {it.name}
                  </Text>
                  <Text style={styles.itemTotal}>{formatMoney(it.total)}</Text>
                </View>
              ))}
              {e.note ? <Text style={styles.entryNote}>{e.note}</Text> : null}
            </View>
          ))}

          {/* Payments */}
          <Text style={styles.section}>
            Payments ({due.payments?.length ?? 0})
          </Text>
          {due.payments?.length ? (
            due.payments.map((p) => (
              <View key={p._id} style={[styles.card, styles.payment]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.paymentAmount}>
                    {formatMoney(p.amount)}
                  </Text>
                  <Text style={styles.entryMeta}>
                    Received by {who(p.by)} · {when(p.createdAt)}
                    {p.note ? ` · ${p.note}` : ""}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={styles.empty}>No payments yet.</Text>
          )}
        </>
      ) : null}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  balanceBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 2,
  },
  balanceCleared: { backgroundColor: "#E6F4EA" },
  balanceLabel: { fontSize: 13, color: colors.textMuted },
  balance: {
    fontSize: 30,
    fontWeight: "700",
    color: colors.primary,
    fontVariant: ["tabular-nums"],
  },
  balanceMeta: { fontSize: 13, color: colors.textMuted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
    paddingVertical: spacing.sm,
  },
  editBox: { gap: spacing.md, paddingVertical: spacing.sm },
  payBox: { gap: spacing.md, paddingBottom: spacing.sm },
  row: { flexDirection: "row", gap: spacing.sm },
  link: {
    color: colors.primary,
    fontWeight: "600",
    paddingVertical: spacing.md,
  },
  section: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  entryHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    paddingVertical: spacing.xs,
  },
  entryAmount: { fontSize: 16, fontWeight: "700", color: colors.text },
  entryMeta: { fontSize: 12, color: colors.textMuted },
  entryNote: {
    fontSize: 13,
    color: colors.textMuted,
    paddingBottom: spacing.xs,
  },
  item: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2,
  },
  itemName: { flex: 1, fontSize: 14, color: colors.text },
  itemTotal: {
    fontSize: 14,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  event: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  eventTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  eventWho: { fontSize: 13, color: colors.text },
  eventAmount: {
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  payment: { flexDirection: "row", alignItems: "center" },
  paymentAmount: { fontSize: 16, fontWeight: "700", color: "#1E7B34" },
  empty: { color: colors.textMuted, textAlign: "center" },
});
