import type { Actor } from './dues';

export type OrderStatus = 'pending' | 'completed';

export type Order = {
  _id: string;
  /** What was ordered, as plain text. */
  details: string;
  customerName?: string;
  customerPhone?: string;
  status: OrderStatus;
  completedAt?: string;
  completedBy?: Actor;
  createdBy: Actor;
  createdAt: string;
  updatedAt: string;
};

export type OrderInput = { details?: string; customerName?: string; customerPhone?: string; status?: OrderStatus };
