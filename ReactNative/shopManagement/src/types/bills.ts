import type { Actor } from './dues';

export type BillLine = {
  /** Product id, or just a line id for a custom item. */
  product: string;
  /** Typed at the counter (e.g. "Pen" at ₹5); not in the product list, no stock. */
  custom?: boolean;
  name: string;
  sku?: string;
  price: number;
  qty: number;
  /** ₹ off this line. */
  discount?: number;
  /** Price per unit agreed at the counter, if one was set. */
  sellingPrice?: number;
  /** price × qty − discount */
  total: number;
  maxDiscountPct?: number;
};

export type Bill = {
  _id: string;
  number: number;
  /** Empty = walk-in, shown as "Customer". */
  customerName?: string;
  /** Only in the detail response. */
  items?: BillLine[];
  subtotal?: number;
  discount?: number;
  total: number;
  /** "due" while the customer's due is unpaid; then "paid" and `due` is removed. */
  status: 'paid' | 'due';
  due?: string;
  createdBy: Actor;
  edits?: { by: Actor; at: string }[];
  createdAt: string;
  updatedAt: string;
};

/** One item sent when billing: quantity and its own ₹ discount. */
export type BillItemInput =
  | { product: string; qty: number; discount?: number; sellingPrice?: number }
  | { custom: true; name: string; price: number; qty: number; discount?: number };

export type NewBill = {
  items: BillItemInput[];
  customerName?: string;
};

export type BillFilter = { from?: string; to?: string; createdBy?: string; status?: 'paid' | 'due' };

export type BillUpdate = {
  customerName?: string;
  items?: BillItemInput[];
};
