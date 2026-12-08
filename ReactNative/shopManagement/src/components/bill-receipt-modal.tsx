import { Button } from '@/components/button';
import { BillView } from '@/components/bill-view';
import { SheetModal } from '@/components/sheet-modal';
import type { Bill } from '@/types/bills';

// Shown right after a sale: the bill that was just generated.
export function BillReceiptModal({ bill, onClose }: { bill: Bill | null; onClose: () => void }) {
  return (
    <SheetModal visible={!!bill} title={bill?.status === 'due' ? 'Bill generated (on due)' : 'Bill generated'} onClose={onClose}>
      {bill ? <BillView bill={bill} /> : null}
      <Button title="Done" onPress={onClose} />
    </SheetModal>
  );
}
