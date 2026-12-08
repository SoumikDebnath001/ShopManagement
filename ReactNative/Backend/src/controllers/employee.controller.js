import employeeModel from '../Models/employee.model.js';
import { validateEmployeeUpdate } from '../utils/validate.js';

// Fields an employee may change on their own account. Password and email are
// managed by the admin only.
const SELF_EDITABLE = ['username', 'phone'];

// PATCH /api/employee/me  (employee only)  Body: any of { username, phone }
export const updateMyProfile = async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const forbidden = Object.keys(body).filter((k) => !SELF_EDITABLE.includes(k));
    if (forbidden.length) {
      return res.status(403).json({
        code: 'FORBIDDEN_FIELDS',
        message: `You can only change your username and phone number. Ask the admin to change: ${forbidden.join(', ')}.`,
      });
    }

    const { errors, value } = validateEmployeeUpdate(body);
    if (errors) return res.status(400).json({ code: 'VALIDATION_ERROR', message: errors[0], errors });

    const employee = await employeeModel.findById(req.auth.userId);
    if (!employee) return res.status(404).json({ code: 'NOT_FOUND', message: 'Account not found.' });

    employee.set(value);
    await employee.save();
    return res.json({ message: 'Profile updated.', user: employee.toJSON() });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ code: 'DUPLICATE', message: 'That username is already taken.' });
    }
    next(error);
  }
};
