import type { Actor } from './dues';

export type LowStockItem = { _id: string; name: string; sku?: string; stock: number };

export type RestockEntry = {
  _id: string;
  product: string;
  name: string;
  qty: number;
  stockAfter: number;
  note?: string;
  by: Actor;
  createdAt: string;
};
