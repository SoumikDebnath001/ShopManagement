import type { Actor } from './dues';

export type VendorTx = {
  _id: string;
  type: 'due' | 'payment';
  amount: number;
  note?: string;
  balanceAfter: number;
  by: Actor;
  createdAt: string;
};

export type Vendor = {
  _id: string;
  name: string;
  phone?: string;
  /** What the shop still owes this vendor. */
  due: number;
  /** Only in the detail response, newest first. */
  transactions?: VendorTx[];
  createdAt: string;
  updatedAt: string;
};
