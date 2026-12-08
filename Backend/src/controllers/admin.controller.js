import crypto from 'crypto';
import config from '../config/config.js';
import adminModel from '../Models/admin.model.js';
import employeeModel from '../Models/employee.model.js';
import { hashPassword } from '../utils/password.js';
import { validateAdminSetup, validateEmployee } from '../utils/validate.js';

// Constant-time compare, so response timing doesn't leak the setup key.
const keyMatches = (given) => {
  if (typeof given !== 'string') return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(config.ADMIN_SETUP_KEY).digest();
  return crypto.timingSafeEqual(a, b);
};

// POST /api/admin/setup  (header X-Setup-Key)
// Creates THE admin. Works exactly once: afterwards it always answers 409.
export const setupAdmin = async (req, res, next) => {
  try {
    if (!keyMatches(req.get('x-setup-key'))) {
      return res.status(403).json({ code: 'INVALID_SETUP_KEY', message: 'Invalid setup key.' });
    }
    if (await adminModel.exists({})) {
      return res.status(409).json({ code: 'ADMIN_EXISTS', message: 'An admin already exists.' });
    }

    const { errors, value } = validateAdminSetup(req.body);
    if (errors) return res.status(400).json({ code: 'VALIDATION_ERROR', message: errors[0], errors });

    const admin = await adminModel.create({
      username: value.username,
      password: await hashPassword(value.password),
    });
    return res.status(201).json({ message: 'Admin created. You can now log in.', admin: admin.toJSON() });
  } catch (error) {
    // The unique `singleton` index rejects a second admin even when two requests race.
    if (error?.code === 11000) {
      return res.status(409).json({ code: 'ADMIN_EXISTS', message: 'An admin already exists.' });
    }
    next(error);
  }
};

// POST /api/admin/employees  (admin only)
export const createEmployee = async (req, res, next) => {
  try {
    const { errors, value } = validateEmployee(req.body);
    if (errors) return res.status(400).json({ code: 'VALIDATION_ERROR', message: errors[0], errors });

    const employee = await employeeModel.create({
      ...value,
      password: await hashPassword(value.password),
      createdBy: req.auth.userId,
    });
    return res.status(201).json({ message: `Employee ${employee.username} created.`, employee: employee.toJSON() });
  } catch (error) {
    if (error?.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0] || 'field';
      return res.status(409).json({ code: 'DUPLICATE', message: `That ${field} is already in use.` });
    }
    next(error);
  }
};

// GET /api/admin/employees  (admin only)
export const listEmployees = async (_req, res, next) => {
  try {
    const employees = await employeeModel.find().sort({ createdAt: -1 }).limit(500);
    return res.json({ employees: employees.map((e) => e.toJSON()) });
  } catch (error) {
    next(error);
  }
};
