import { normalizePhone, PHONE_ERROR } from './phone.js';

// Input checks for the auth endpoints. Every field must be a plain string: objects
// such as { "$gt": "" } are rejected before they can reach a database query.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME = /^[a-zA-Z0-9_.-]{3,30}$/;

const isString = (v) => typeof v === 'string';

// Password rules follow NIST SP 800-63B: length matters, forced symbol mixes don't.
// The 128 cap stops multi-megabyte "passwords" from tying up the hasher.
const checkPassword = (password) => {
  if (!isString(password)) return 'Password is required.';
  if (password.length < 12) return 'Password must be at least 12 characters.';
  if (password.length > 128) return 'Password must be at most 128 characters.';
  return null;
};

const checkUsername = (username) =>
  !isString(username) || !USERNAME.test(username.trim())
    ? 'Username must be 3-30 characters: letters, numbers, _ . -'
    : null;

const result = (errors, value) => (errors.length ? { errors } : { value });

// Admin setup: username + password only.
export const validateAdminSetup = (body = {}) => {
  const { username, password } = body;
  const errors = [checkUsername(username), checkPassword(password)].filter(Boolean);
  return result(errors, { username: username?.trim?.().toLowerCase(), password });
};

// Admin creates an employee: username, password, email, phone.
export const validateEmployee = (body = {}) => {
  const { username, password, email, phone } = body;
  const errors = [checkUsername(username), checkPassword(password)].filter(Boolean);

  if (!isString(email) || email.length > 254 || !EMAIL.test(email.trim()))
    errors.push('A valid email is required.');

  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) errors.push(PHONE_ERROR);

  return result(errors, {
    username: username?.trim?.().toLowerCase(),
    password,
    email: email?.trim?.().toLowerCase(),
    phone: cleanPhone,
  });
};

// Admin edits an employee: every field optional, password only when resetting it.
export const validateEmployeeUpdate = (body = {}) => {
  const { username, password, email, phone } = body;
  const errors = [];
  const value = {};

  if (username !== undefined) {
    const err = checkUsername(username);
    if (err) errors.push(err);
    else value.username = username.trim().toLowerCase();
  }
  if (email !== undefined) {
    if (!isString(email) || email.length > 254 || !EMAIL.test(email.trim())) errors.push('A valid email is required.');
    else value.email = email.trim().toLowerCase();
  }
  if (phone !== undefined) {
    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone) errors.push(PHONE_ERROR);
    else value.phone = cleanPhone;
  }
  if (password !== undefined && password !== '') {
    const err = checkPassword(password);
    if (err) errors.push(err);
    else value.password = password;
  }
  if (!errors.length && !Object.keys(value).length) errors.push('Nothing to update.');
  return result(errors, value);
};

// Login (both roles): username + password.
export const validateLogin = (body = {}) => {
  const { username, password } = body;
  if (!isString(username) || !isString(password) || username.length > 30 || password.length > 128 || !password) {
    return { errors: ['Username and password are required.'] };
  }
  return { value: { username: username.trim().toLowerCase(), password } };
};
