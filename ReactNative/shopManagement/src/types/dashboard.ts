export type Period = 'day' | 'month' | 'year';

export type DashboardData = {
  period: Period;
  date: string;
  products: number;
  categories: number;
  subCategories: number;
  sales: { amount: number; bills: number };
  dues: { given: number; collected: number; outstanding: number };
  orders: { total: number; pending: number };
  restock: { threshold: number; count: number; items: { _id: string; name: string; stock: number }[] };
};
