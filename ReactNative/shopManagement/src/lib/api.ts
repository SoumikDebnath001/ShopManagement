import { API_URL } from '@/constants/config';
import type { Employee, EmployeeUpdate, NewEmployee, Note, Role, SessionResponse, User } from '@/types/auth';
import type { Category, Product, ProductInput, SubCategory } from '@/types/catalog';
import type { Bill, BillFilter, BillUpdate, NewBill } from '@/types/bills';
import type { DashboardData, Period } from '@/types/dashboard';
import type { EmployeeDashboard } from '@/types/employee-dashboard';
import type { LowStockItem, RestockEntry } from '@/types/restock';
import type { Vendor } from '@/types/vendors';
import type { Order, OrderInput, OrderStatus } from '@/types/orders';
import type { Customer, Due, NewDue } from '@/types/dues';

import { clearStoredSession, saveStoredSession } from './token-storage';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// In-memory session state. The access token never touches disk.
type Tokens = { role: Role; accessToken: string; refreshToken: string };
let tokens: Tokens | null = null;
let refreshing: Promise<boolean> | null = null;
let onSessionExpired: (() => void) | null = null;

export const setSessionExpiredHandler = (fn: (() => void) | null) => {
  onSessionExpired = fn;
};

const REQUEST_TIMEOUT_MS = 15000;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  // Without a timeout, an unreachable server can leave the app waiting forever.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        // Tells the backend to return / accept the refresh token in the body.
        'X-Client': 'mobile',
        ...init.headers,
      },
    });
  } catch {
    clearTimeout(timer);
    throw new ApiError(
      `Cannot reach the server at ${API_URL}. Make sure the backend is running and your phone is on the same Wi-Fi.`,
      0,
      'NETWORK'
    );
  }
  // The timeout also covers reading the reply, so a reply that stalls halfway
  // can't leave the screen spinning forever.
  const body = await res.json().catch(() => ({}));
  clearTimeout(timer);
  if (!res.ok) throw new ApiError(body.message ?? `Request failed (${res.status})`, res.status, body.code);
  return body as T;
}

async function storeSession(data: SessionResponse) {
  tokens = { role: data.role, accessToken: data.accessToken, refreshToken: data.refreshToken };
  await saveStoredSession({ role: data.role, refreshToken: data.refreshToken });
}

// Rotates the refresh token. Concurrent callers share one in-flight request,
// because the backend treats a reused refresh token as theft.
async function refreshTokens(): Promise<boolean> {
  if (!tokens) return false;
  refreshing ??= (async () => {
    const current = tokens!;
    try {
      const data = await request<SessionResponse>(`/api/${current.role}/auth/refresh`, {
        method: 'POST',
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      await storeSession(data);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        tokens = null;
        await clearStoredSession();
        onSessionExpired?.();
      }
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

// Authenticated request: adds the Bearer token, refreshes once on expiry and retries.
async function authed<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!tokens) throw new ApiError('Not logged in.', 401);
  const call = () =>
    request<T>(path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${tokens!.accessToken}` } });
  try {
    return await call();
  } catch (e) {
    if (e instanceof ApiError && e.code === 'TOKEN_EXPIRED' && (await refreshTokens())) return call();
    if (e instanceof ApiError && e.code === 'SESSION_REVOKED') {
      tokens = null;
      await clearStoredSession();
      onSessionExpired?.();
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------
export const authApi = {
  async login(role: Role, username: string, password: string) {
    const data = await request<SessionResponse>(`/api/${role}/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    await storeSession(data);
    return data;
  },

  // Restores a session from the stored refresh token on app launch.
  async restore(role: Role, refreshToken: string) {
    tokens = { role, accessToken: '', refreshToken };
    if (!(await refreshTokens())) return null;
    return authed<{ role: Role; user: User }>(`/api/${role}/auth/me`);
  },

  async logout() {
    const current = tokens;
    tokens = null;
    await clearStoredSession();
    if (!current) return;
    // Best effort: the local session is already gone even if the server is unreachable.
    await request(`/api/${current.role}/auth/logout`, {
      method: 'POST',
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    }).catch(() => {});
  },

  async logoutAll() {
    if (!tokens) return;
    await authed(`/api/${tokens.role}/auth/logout-all`, { method: 'POST' });
    tokens = null;
    await clearStoredSession();
  },
};

export const adminApi = {
  listEmployees: () => authed<{ employees: Employee[] }>('/api/admin/employees'),
  createEmployee: (data: NewEmployee) =>
    authed<{ message: string; employee: Employee }>('/api/admin/employees', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateEmployee: (id: string, data: EmployeeUpdate) =>
    authed<{ message: string; employee: Employee }>(`/api/admin/employees/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  setEmployeeAccess: (id: string, active: boolean) =>
    authed<{ message: string; employee: Employee }>(`/api/admin/employees/${encodeURIComponent(id)}/access`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),
  deleteEmployee: (id: string) =>
    authed<{ message: string; id: string }>(`/api/admin/employees/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};

export const employeeApi = {
  // Employees can change only their own username and phone number.
  updateMe: (data: { username?: string; phone?: string }) =>
    authed<{ message: string; user: Employee }>('/api/employee/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  listNotes: () => authed<{ notes: Note[] }>('/api/employee/notes'),
  createNote: (text: string) =>
    authed<{ note: Note }>('/api/employee/notes', { method: 'POST', body: JSON.stringify({ text }) }),
  updateNote: (id: string, data: { text?: string; pinned?: boolean }) =>
    authed<{ note: Note }>(`/api/employee/notes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteNote: (id: string) =>
    authed<{ id: string }>(`/api/employee/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

const json = (method: string, data?: unknown): RequestInit => ({
  method,
  ...(data !== undefined && { body: JSON.stringify(data) }),
});
const id = encodeURIComponent;

// Catalogue management (admin only).
export const catalogApi = {
  listCategories: () => authed<{ categories: Category[] }>('/api/admin/categories'),
  createCategory: (name: string) =>
    authed<{ category: Category }>('/api/admin/categories', json('POST', { name })),
  updateCategory: (categoryId: string, name: string) =>
    authed<{ category: Category }>(`/api/admin/categories/${id(categoryId)}`, json('PATCH', { name })),
  deleteCategory: (categoryId: string) => authed(`/api/admin/categories/${id(categoryId)}`, json('DELETE')),

  createSubCategory: (categoryId: string, name: string) =>
    authed<{ subCategory: SubCategory }>('/api/admin/subcategories', json('POST', { name, category: categoryId })),
  updateSubCategory: (subId: string, name: string) =>
    authed<{ subCategory: SubCategory }>(`/api/admin/subcategories/${id(subId)}`, json('PATCH', { name })),
  deleteSubCategory: (subId: string) => authed(`/api/admin/subcategories/${id(subId)}`, json('DELETE')),

  listProducts: () => authed<{ products: Product[] }>('/api/admin/products'),
  /** Product that has this barcode / code, or null when none does. */
  findProductByCode: async (code: string) => {
    try {
      const { product } = await authed<{ product: Product }>(`/api/admin/products/by-code/${id(code.trim())}`);
      return product;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  createProduct: (data: ProductInput) =>
    authed<{ product: Product }>('/api/admin/products', json('POST', data)),
  updateProduct: (productId: string, data: Partial<ProductInput>) =>
    authed<{ product: Product }>(`/api/admin/products/${id(productId)}`, json('PATCH', data)),
  deleteProduct: (productId: string) => authed(`/api/admin/products/${id(productId)}`, json('DELETE')),
};

// Employees may add categories, sub-categories and products (never edit or
// delete them, and never see or set the actual price).
export const employeeCatalogApi = {
  listCategories: () => authed<{ categories: Category[] }>('/api/employee/categories'),
  createCategory: (name: string) =>
    authed<{ category: Category }>('/api/employee/categories', json('POST', { name })),
  createSubCategory: (categoryId: string, name: string) =>
    authed<{ subCategory: SubCategory }>('/api/employee/subcategories', json('POST', { name, category: categoryId })),
  listProducts: () => authed<{ products: Product[] }>('/api/employee/products'),
  findProductByCode: async (code: string) => {
    try {
      const { product } = await authed<{ product: Product }>(`/api/employee/products/by-code/${id(code.trim())}`);
      return product;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  createProduct: (data: Omit<ProductInput, 'costPrice'>) =>
    authed<{ product: Product }>('/api/employee/products', json('POST', data)),
};

/** The catalogue calls both roles share (list and add). */
export const catalogFor = (role: Role) => (role === 'admin' ? catalogApi : employeeCatalogApi);

// Product look-up for either role: admins use the admin routes (with the actual
// price), employees the read-only employee routes (without it).
export const productLookupApi = (role: Role) => ({
  list: () => authed<{ products: Product[] }>(`/api/${role}/products`),
  findByCode: async (code: string) => {
    try {
      const { product } = await authed<{ product: Product }>(`/api/${role}/products/by-code/${id(code.trim())}`);
      return product;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
});

// Putting a bill on a customer's due (Fast Billing, both roles).
export const billingDueApi = (role: Role) => ({
  /** Returning customer by phone, with what they already owe; null if new. */
  findCustomer: async (phone: string) => {
    try {
      return await authed<{ customer: Customer; openBalance: number }>(
        `/api/${role}/customers/by-phone/${id(phone.trim())}`
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  createDue: (data: NewDue) =>
    authed<{ amount: number; due: Due; bill: Bill }>(`/api/${role}/dues`, json('POST', data)),
  /** A fully paid sale: saves the bill and reduces stock. */
  createBill: (data: NewBill) => authed<{ message: string; bill: Bill }>(`/api/${role}/bills`, json('POST', data)),
});

// Due management (admin and employee alike). There is no delete: dues are permanent records.
export const duesApiFor = (role: Role) => ({
  list: (status: 'open' | 'cleared') =>
    authed<{ dues: Due[]; outstanding: number }>(`/api/${role}/dues?status=${status}`),
  get: (dueId: string) => authed<{ due: Due }>(`/api/${role}/dues/${id(dueId)}`),
  addPayment: (dueId: string, amount: number, note?: string) =>
    authed<{ message: string; due: Due }>(`/api/${role}/dues/${id(dueId)}/payments`, json('POST', { amount, note })),
  updateCustomer: (customerId: string, data: { name?: string; phone?: string | null }) =>
    authed<{ customer: Customer }>(`/api/${role}/customers/${id(customerId)}`, json('PATCH', data)),
});

// Admin dashboard figures for the day, month or year containing `date` (YYYY-MM-DD).
export const dashboardApi = {
  /** Employee: today's figures (own sales / bills / dues; shop-wide restock and orders). */
  employee: () => authed<EmployeeDashboard>('/api/employee/dashboard'),
  get: (period: Period, date: string) =>
    authed<DashboardData>(`/api/admin/dashboard?period=${period}&date=${encodeURIComponent(date)}`),
};

// Bills. Admin: all bills, can edit. Employee: only bills they created, view only.
export const billsApiFor = (role: Role) => ({
  list: (f: BillFilter) => {
    const q = new URLSearchParams();
    if (f.from) q.set('from', f.from);
    if (f.to) q.set('to', f.to);
    if (f.createdBy) q.set('createdBy', f.createdBy);
    if (f.status) q.set('status', f.status);
    return authed<{ bills: Bill[]; summary: { count: number; total: number } }>(`/api/${role}/bills?${q}`);
  },
  get: (billId: string) => authed<{ bill: Bill }>(`/api/${role}/bills/${id(billId)}`),
  /** Admin only. */
  update: (billId: string, data: BillUpdate) =>
    authed<{ message: string; bill: Bill }>(`/api/admin/bills/${id(billId)}`, json('PATCH', data)),
});
export const billsApi = billsApiFor('admin');

// Restock (admin and employee): what is running low, and adding stock that arrived.
export const restockApi = (role: Role) => ({
  get: () =>
    authed<{ threshold: number; needed: LowStockItem[]; recent: RestockEntry[] }>(`/api/${role}/restock`),
  add: (productId: string, qty: number, note?: string) =>
    authed<{ message: string; product: { _id: string; name: string; stock: number } }>(
      `/api/${role}/products/${id(productId)}/restock`,
      json('POST', { qty, ...(note?.trim() && { note: note.trim() }) })
    ),
});

// Vendors (admin only).
export const vendorsApi = {
  list: () => authed<{ vendors: Vendor[]; totalDue: number }>('/api/admin/vendors'),
  get: (vendorId: string) => authed<{ vendor: Vendor }>(`/api/admin/vendors/${id(vendorId)}`),
  create: (data: { name: string; phone?: string; due?: number }) =>
    authed<{ vendor: Vendor }>('/api/admin/vendors', json('POST', data)),
  update: (vendorId: string, data: { name?: string; phone?: string | null }) =>
    authed<{ vendor: Vendor }>(`/api/admin/vendors/${id(vendorId)}`, json('PATCH', data)),
  remove: (vendorId: string) => authed<{ message: string }>(`/api/admin/vendors/${id(vendorId)}`, { method: 'DELETE' }),
  addTransaction: (vendorId: string, type: 'payment' | 'due', amount: number, note?: string) =>
    authed<{ message: string; vendor: Vendor }>(
      `/api/admin/vendors/${id(vendorId)}/transactions`,
      json('POST', { type, amount, ...(note?.trim() && { note: note.trim() }) })
    ),
};

// Customer orders (admin and employee).
export const ordersApi = (role: Role) => ({
  list: (status: OrderStatus) =>
    authed<{ orders: Order[]; counts: Record<OrderStatus, number> }>(`/api/${role}/orders?status=${status}`),
  create: (data: OrderInput) => authed<{ order: Order }>(`/api/${role}/orders`, json('POST', data)),
  update: (orderId: string, data: OrderInput) =>
    authed<{ message: string; order: Order }>(`/api/${role}/orders/${id(orderId)}`, json('PATCH', data)),
  remove: (orderId: string) => authed<{ message: string }>(`/api/${role}/orders/${id(orderId)}`, { method: 'DELETE' }),
});
