import { createOrder, deleteOrder, listOrders, updateOrder } from '../controllers/order.controller.js';
import {
  addVendorTransaction,
  createVendor,
  deleteVendor,
  getVendor,
  listVendors,
  updateVendor,
} from '../controllers/vendor.controller.js';
import { getRestock, restockProduct } from '../controllers/restock.controller.js';
import { Router } from 'express';

import adminModel from '../Models/admin.model.js';
import { makeSessionControllers } from '../controllers/session.controller.js';
import {
  setupAdmin,
  createEmployee,
  listEmployees,
  updateEmployee,
  setEmployeeAccess,
  deleteEmployee,
} from '../controllers/admin.controller.js';
import {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  createSubCategory,
  updateSubCategory,
  deleteSubCategory,
  listProducts,
  findProductByCode,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../controllers/catalog.controller.js';
import {
  findCustomerByPhone,
  updateCustomer,
  createDue,
  listDues,
  getDue,
  addPayment,
} from '../controllers/due.controller.js';
import { getDashboard } from '../controllers/dashboard.controller.js';
import { createBill, listBills, getBill, updateBill } from '../controllers/bill.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { loginLimiter, refreshLimiter, setupLimiter, createEmployeeLimiter } from '../middlewares/rateLimit.middleware.js';
import { ROLES } from '../utils/token.js';

const adminRouter = Router();
const session = makeSessionControllers(ROLES.ADMIN, adminModel);
const adminOnly = requireAuth(ROLES.ADMIN);

// Tokens must never be stored by browsers or proxies.
adminRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// One-time admin creation (curl, with the X-Setup-Key header).
adminRouter.post('/setup', setupLimiter, setupAdmin);

// Admin login (separate URL from employees).
adminRouter.post('/auth/login', loginLimiter, session.login);
adminRouter.post('/auth/refresh', refreshLimiter, session.refresh);
adminRouter.post('/auth/logout', session.logout);
adminRouter.post('/auth/logout-all', adminOnly, session.logoutAll);
adminRouter.get('/auth/me', adminOnly, session.me);

// Only the admin can add employees.
adminRouter.post('/employees', adminOnly, createEmployeeLimiter, createEmployee);
adminRouter.get('/employees', adminOnly, listEmployees);
adminRouter.patch('/employees/:id', adminOnly, updateEmployee);
adminRouter.patch('/employees/:id/access', adminOnly, setEmployeeAccess);
adminRouter.delete('/employees/:id', adminOnly, deleteEmployee);

// Catalogue: categories → sub-categories → products.
adminRouter.get('/categories', adminOnly, listCategories);
adminRouter.post('/categories', adminOnly, createCategory);
adminRouter.patch('/categories/:id', adminOnly, updateCategory);
adminRouter.delete('/categories/:id', adminOnly, deleteCategory);

adminRouter.post('/subcategories', adminOnly, createSubCategory);
adminRouter.patch('/subcategories/:id', adminOnly, updateSubCategory);
adminRouter.delete('/subcategories/:id', adminOnly, deleteSubCategory);

adminRouter.get('/products', adminOnly, listProducts);
adminRouter.get('/products/by-code/:code', adminOnly, findProductByCode);
adminRouter.post('/products', adminOnly, createProduct);
adminRouter.patch('/products/:id', adminOnly, updateProduct);
adminRouter.delete('/products/:id', adminOnly, deleteProduct);

// Customers and dues. Dues can be updated (payments) but never deleted.
adminRouter.get('/customers/by-phone/:phone', adminOnly, findCustomerByPhone);
adminRouter.patch('/customers/:id', adminOnly, updateCustomer);
adminRouter.get('/dues', adminOnly, listDues);
adminRouter.post('/dues', adminOnly, createDue);
adminRouter.get('/dues/:id', adminOnly, getDue);
adminRouter.post('/dues/:id/payments', adminOnly, addPayment);

// Bills (fully paid sales). Only the admin can view and edit them.
adminRouter.post('/bills', adminOnly, createBill);
adminRouter.get('/bills', adminOnly, listBills);
adminRouter.get('/bills/:id', adminOnly, getBill);
adminRouter.patch('/bills/:id', adminOnly, updateBill);

// Dashboard figures for a day, month or year (admin only).
adminRouter.get('/dashboard', adminOnly, getDashboard);

// Restock: products running low, and adding stock that arrived.
adminRouter.get('/restock', adminOnly, getRestock);
adminRouter.post('/products/:id/restock', adminOnly, restockProduct);

// Vendors (admin only): what the shop owes each supplier.
adminRouter.get('/vendors', adminOnly, listVendors);
adminRouter.post('/vendors', adminOnly, createVendor);
adminRouter.get('/vendors/:id', adminOnly, getVendor);
adminRouter.patch('/vendors/:id', adminOnly, updateVendor);
adminRouter.delete('/vendors/:id', adminOnly, deleteVendor);
adminRouter.post('/vendors/:id/transactions', adminOnly, addVendorTransaction);

// Customer orders (plain text): pending until delivered / stocked.
adminRouter.get('/orders', adminOnly, listOrders);
adminRouter.post('/orders', adminOnly, createOrder);
adminRouter.patch('/orders/:id', adminOnly, updateOrder);
adminRouter.delete('/orders/:id', adminOnly, deleteOrder);

export default adminRouter;
