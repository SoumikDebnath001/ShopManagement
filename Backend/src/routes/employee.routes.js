import { Router } from 'express';

import employeeModel from '../Models/employee.model.js';
import { makeSessionControllers } from '../controllers/session.controller.js';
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

export default employeeRouter;
