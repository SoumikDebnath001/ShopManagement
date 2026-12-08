import crypto from 'crypto';
import mongoose from 'mongoose';
import config from '../config/config.js';
import adminModel from '../Models/admin.model.js';
import employeeModel from '../Models/employee.model.js';
import noteModel from '../Models/note.model.js';
import { hashPassword } from '../utils/password.js';
import { validateAdminSetup, validateEmployee, validateEmployeeUpdate } from '../utils/validate.js';
import { revokeAllSessions, ROLES } from '../utils/token.js';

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
    if (error?.code === 11000) return duplicateResponse(res, error);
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

// Shared: 400 on a malformed id, 404 when no such employee.
const findEmployeeOr404 = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    res.status(400).json({ code: 'INVALID_ID', message: 'Invalid employee id.' });
    return null;
  }
  const employee = await employeeModel.findById(id);
  if (!employee) res.status(404).json({ code: 'NOT_FOUND', message: 'Employee not found.' });
  return employee;
};

const duplicateResponse = (res, error) => {
  const field = Object.keys(error.keyPattern || {})[0] || 'field';
  return res.status(409).json({ code: 'DUPLICATE', message: `That ${field} is already in use.` });
};

// PATCH /api/admin/employees/:id  (admin only)
// Body: any of { username, email, phone, password }. A new password logs the
// employee out everywhere, so the old password can't keep a session alive.
export const updateEmployee = async (req, res, next) => {
  try {
    const employee = await findEmployeeOr404(req, res);
    if (!employee) return;

    const { errors, value } = validateEmployeeUpdate(req.body);
    if (errors) return res.status(400).json({ code: 'VALIDATION_ERROR', message: errors[0], errors });

    const passwordChanged = Boolean(value.password);
    if (passwordChanged) {
      value.password = await hashPassword(value.password);
      value.failedLoginAttempts = 0;
      value.lockUntil = null;
    }
    employee.set(value);
    await employee.save();
    if (passwordChanged) await revokeAllSessions(ROLES.EMPLOYEE, employee._id, 'password_reset');

    return res.json({ message: `Employee ${employee.username} updated.`, employee: employee.toJSON() });
  } catch (error) {
    if (error?.code === 11000) return duplicateResponse(res, error);
    next(error);
  }
};

// PATCH /api/admin/employees/:id/access  (admin only)
// Body: { active: boolean }. Revoking ends every session of that employee at once.
export const setEmployeeAccess = async (req, res, next) => {
  try {
    if (typeof req.body?.active !== 'boolean') {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: '`active` must be true or false.' });
    }
    const employee = await findEmployeeOr404(req, res);
    if (!employee) return;

    employee.isActive = req.body.active;
    await employee.save();
    if (!employee.isActive) await revokeAllSessions(ROLES.EMPLOYEE, employee._id, 'access_revoked');

    return res.json({
      message: employee.isActive
        ? `Access restored for ${employee.username}.`
        : `Access revoked for ${employee.username}.`,
      employee: employee.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/admin/employees/:id  (admin only)
export const deleteEmployee = async (req, res, next) => {
  try {
    const employee = await findEmployeeOr404(req, res);
    if (!employee) return;

    await revokeAllSessions(ROLES.EMPLOYEE, employee._id, 'account_deleted');
    await noteModel.deleteMany({ employee: employee._id });
    await employee.deleteOne();
    return res.json({ message: `Employee ${employee.username} deleted.`, id: String(employee._id) });
  } catch (error) {
    next(error);
  }
};
