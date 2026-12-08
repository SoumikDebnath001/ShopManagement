import type { Role } from './auth';

export type Customer = {
  _id: string;
  name: string;
  phone?: string;
  createdAt: string;
  updatedAt: string;
};

export type Actor = { role: Role; user: string; username?: string };

export type DueItem = { product: string; name: string; sku?: string; price: number; qty: number; discount?: number; total: number };

export type DueEntry = {
  _id: string;
  amount: number;
  items: DueItem[];
  note?: string;
  by: Actor;
  /** The bill generated for this entry. */
  billNumber?: number;
  createdAt: string;
};

export type DuePayment = { _id: string; amount: number; note?: string; by: Actor; createdAt: string };

export type Due = {
  _id: string;
  customer: Customer;
  status: 'open' | 'cleared';
  total: number;
  paid: number;
  balance: number;
  /** Only in the detail response. */
  entries?: DueEntry[];
  payments?: DuePayment[];
  clearedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type NewDue = {
  customer: { name: string; phone?: string };
  items: import('./bills').BillItemInput[];
};
