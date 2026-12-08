import { Router } from 'express';

import adminModel from '../Models/admin.model.js';
import { makeSessionControllers } from '../controllers/session.controller.js';
import { setupAdmin, createEmployee, listEmployees } from '../controllers/admin.controller.js';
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

export default adminRouter;
