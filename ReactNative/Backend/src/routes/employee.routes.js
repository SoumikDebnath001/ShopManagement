import { getEmployeeDashboard } from '../controllers/dashboard.controller.js';
import { createCategory, createProductForEmployee, createSubCategory, listCategories } from '../controllers/catalog.controller.js';
import { getBill, listBills } from '../controllers/bill.controller.js';
import { createOrder, deleteOrder, listOrders, updateOrder } from '../controllers/order.controller.js';
import { getRestock, restockProduct } from '../controllers/restock.controller.js';
import { Router } from 'express';

import employeeModel from '../Models/employee.model.js';
import { makeSessionControllers } from '../controllers/session.controller.js';
import { updateMyProfile } from '../controllers/employee.controller.js';
import { listNotes, createNote, updateNote, deleteNote } from '../controllers/note.controller.js';
import { listProductsForEmployee, findProductByCodeForEmployee } from '../controllers/catalog.controller.js';
import { addPayment, createDue, findCustomerByPhone, getDue, listDues, updateCustomer } from '../controllers/due.controller.js';
import { createBill } from '../controllers/bill.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { loginLimiter, refreshLimiter } from '../middlewares/rateLimit.middleware.js';
import { ROLES } from '../utils/token.js';

const employeeRouter = Router();
const session = makeSessionControllers(ROLES.EMPLOYEE, employeeModel);

employeeRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Employee login (separate URL from admin). There is no sign-up route:
// employees are created by the admin only.
employeeRouter.post('/auth/login', loginLimiter, session.login);
employeeRouter.post('/auth/refresh', refreshLimiter, session.refresh);
employeeRouter.post('/auth/logout', session.logout);
employeeRouter.post('/auth/logout-all', requireAuth(ROLES.EMPLOYEE), session.logoutAll);
employeeRouter.get('/auth/me', requireAuth(ROLES.EMPLOYEE), session.me);

// Employees may edit only their own username and phone number.
employeeRouter.patch('/me', requireAuth(ROLES.EMPLOYEE), updateMyProfile);

// Personal notes (each employee sees only their own).
const employeeOnly = requireAuth(ROLES.EMPLOYEE);
employeeRouter.get('/notes', employeeOnly, listNotes);
employeeRouter.post('/notes', employeeOnly, createNote);
employeeRouter.patch('/notes/:id', employeeOnly, updateNote);
employeeRouter.delete('/notes/:id', employeeOnly, deleteNote);

// Read-only product list for employees (never includes the actual/cost price).
employeeRouter.get('/products', employeeOnly, listProductsForEmployee);
employeeRouter.get('/products/by-code/:code', employeeOnly, findProductByCodeForEmployee);

// Fast Billing: employees can put a bill on a customer's due (not view or edit dues).
employeeRouter.get('/customers/by-phone/:phone', employeeOnly, findCustomerByPhone);
employeeRouter.post('/dues', employeeOnly, createDue);
// Dues section, same as the admin: view, take payments, fix customer details. No delete.
employeeRouter.get('/dues', employeeOnly, listDues);
employeeRouter.get('/dues/:id', employeeOnly, getDue);
employeeRouter.post('/dues/:id/payments', employeeOnly, addPayment);
employeeRouter.patch('/customers/:id', employeeOnly, updateCustomer);
employeeRouter.post('/bills', employeeOnly, createBill);
// Bills: employees see only the ones they created, and cannot edit them.
employeeRouter.get('/bills', employeeOnly, listBills);
employeeRouter.get('/bills/:id', employeeOnly, getBill);

// Catalogue: employees can add categories, sub-categories and products, but not
// edit or delete them (and never see or set the actual price).
employeeRouter.get('/categories', employeeOnly, listCategories);
employeeRouter.post('/categories', employeeOnly, createCategory);
employeeRouter.post('/subcategories', employeeOnly, createSubCategory);
employeeRouter.post('/products', employeeOnly, createProductForEmployee);

// Restock: products running low, and adding stock that arrived.
employeeRouter.get('/restock', employeeOnly, getRestock);
employeeRouter.post('/products/:id/restock', employeeOnly, restockProduct);

// Customer orders (plain text): pending until delivered / stocked.
employeeRouter.get('/orders', employeeOnly, listOrders);
employeeRouter.post('/orders', employeeOnly, createOrder);
employeeRouter.patch('/orders/:id', employeeOnly, updateOrder);
employeeRouter.delete('/orders/:id', employeeOnly, deleteOrder);

// Today's figures for the employee dashboard.
employeeRouter.get('/dashboard', employeeOnly, getEmployeeDashboard);

export default employeeRouter;
