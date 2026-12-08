export type SubCategory = {
  _id: string;
  name: string;
  category: string;
  productCount?: number;
  createdAt: string;
  updatedAt: string;
};

export type Category = {
  _id: string;
  name: string;
  subCategories: SubCategory[];
  productCount?: number;
  createdAt: string;
  updatedAt: string;
};

type NamedRef = { _id: string; name: string };

export type Product = {
  _id: string;
  name: string;
  category: NamedRef;
  subCategory: NamedRef;
  sku?: string;
  /** Selling price. */
  price: number;
  /** Max discount allowed, percent 0-100. */
  discount: number;
  /** Lowest allowed price: selling price minus the max discount. */
  finalPrice: number;
  /** What the shop paid. Only present in admin responses. */
  costPrice?: number;
  stock: number;
  createdAt: string;
  updatedAt: string;
};

export type ProductInput = {
  name: string;
  category: string;
  subCategory: string;
  sku: string | null;
  price: number;
  discount: number;
  costPrice: number;
  stock: number;
};
