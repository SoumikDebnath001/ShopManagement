export type EmployeeDashboard = {
  date: string;
  sales: { amount: number };
  bills: { count: number };
  dues: { amount: number; count: number };
  restock: { count: number; threshold: number };
  orders: { pending: number };
};
