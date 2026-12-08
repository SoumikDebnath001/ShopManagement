import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/constants/theme';
import { formatDateTime, formatMoney } from '@/lib/money';
import type { Bill } from '@/types/bills';

export const billCustomer = (b: Pick<Bill, 'customerName'>) => b.customerName || 'Customer';
export const billCreator = (b: Pick<Bill, 'createdBy'>) =>
  `${b.createdBy.username ?? 'Unknown'}${b.createdBy.role === 'admin' ? ' (Admin)' : ''}`;

// The printed-bill look: items with quantity and total, discount, final total,
// and who created it. A bill on due shows "DUE" and the due id.
export function BillView({ bill }: { bill: Bill }) {
  const items = bill.items ?? [];
  return (
    <View style={styles.paper}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.number}>Bill #{bill.number}</Text>
          <Text style={styles.muted}>{formatDateTime(bill.createdAt)}</Text>
        </View>
        <View style={[styles.badge, bill.status === 'due' ? styles.badgeDue : styles.badgePaid]}>
          <Text style={[styles.badgeText, { color: bill.status === 'due' ? colors.danger : '#1E7B34' }]}>
            {bill.status === 'due' ? 'DUE' : 'PAID'}
          </Text>
        </View>
      </View>

      <Text style={styles.customer}>{billCustomer(bill)}</Text>
      {bill.status === 'due' && bill.due ? (
        <Text style={styles.muted} selectable>
          Due ID: {bill.due}
        </Text>
      ) : null}

      <View style={styles.rule} />
      <View style={styles.row}>
        <Text style={[styles.th, { flex: 1 }]}>Product</Text>
        <Text style={[styles.th, styles.qty]}>Qty</Text>
        <Text style={[styles.th, styles.amt]}>Total</Text>
      </View>
      {items.map((l) => (
        <View key={String(l.product)} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.td}>
              {l.name}
              {l.custom ? <Text style={styles.custom}> (custom)</Text> : null}
            </Text>
            {l.sellingPrice !== undefined && l.sellingPrice !== null ? (
              <Text style={styles.disc}>
                Sold at {formatMoney(l.sellingPrice)} each (MRP {formatMoney(l.price)})
              </Text>
            ) : l.discount ? (
              <Text style={styles.disc}>Discount − {formatMoney(l.discount)}</Text>
            ) : null}
          </View>
          <Text style={[styles.td, styles.qty]}>{l.qty}</Text>
          <Text style={[styles.td, styles.amt]}>{formatMoney(l.total)}</Text>
        </View>
      ))}
      <View style={styles.rule} />

      {bill.discount ? (
        <>
          <Line label="Subtotal" value={formatMoney(bill.subtotal ?? bill.total)} />
          <Line label="Total discount" value={`− ${formatMoney(bill.discount)}`} />
        </>
      ) : null}
      <View style={styles.row}>
        <Text style={styles.totalLabel}>Total</Text>
        <Text style={styles.totalValue}>{formatMoney(bill.total)}</Text>
      </View>

      <Text style={[styles.muted, { marginTop: spacing.sm }]}>Created by {billCreator(bill)}</Text>
      {bill.edits?.length ? (
        <Text style={styles.muted}>
          Edited by {bill.edits[bill.edits.length - 1].by.username ?? 'admin'} ·{' '}
          {formatDateTime(bill.edits[bill.edits.length - 1].at)}
        </Text>
      ) : null}
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.td}>{label}</Text>
      <Text style={styles.td}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  number: { fontSize: 18, fontWeight: '700', color: colors.text },
  customer: { fontSize: 16, fontWeight: '600', color: colors.text, marginTop: spacing.xs },
  muted: { fontSize: 12, color: colors.textMuted },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm },
  badgeDue: { backgroundColor: colors.primarySoft },
  badgePaid: { backgroundColor: '#E6F4EA' },
  badgeText: { fontSize: 12, fontWeight: '700' },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  th: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  td: { fontSize: 14, color: colors.text, fontVariant: ['tabular-nums'] },
  custom: { fontSize: 12, color: colors.textMuted },
  disc: { fontSize: 12, color: '#1E7B34' },
  qty: { width: 40, textAlign: 'center' },
  amt: { width: 90, textAlign: 'right' },
  totalLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
  totalValue: { fontSize: 18, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
});
