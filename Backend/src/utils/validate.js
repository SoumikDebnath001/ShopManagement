// Input checks for the auth endpoints. Every field must be a plain string: objects
// such as { "$gt": "" } are rejected before they can reach a database query.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME = /^[a-zA-Z0-9_.-]{3,30}$/;
// Optional leading +, then 7-15 digits (E.164 length). Spaces, dashes and brackets
// are stripped before the check.
const PHONE = /^\+?[0-9]{7,15}$/;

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

  const cleanPhone = isString(phone) ? phone.replace(/[\s()-]/g, '') : '';
  if (!PHONE.test(cleanPhone)) errors.push('Phone number must be 7-15 digits, optionally starting with +.');

  return result(errors, {
    username: username?.trim?.().toLowerCase(),
    password,
    email: email?.trim?.().toLowerCase(),
    phone: cleanPhone,
  });
};

// Login (both roles): username + password.
export const validateLogin = (body = {}) => {
  const { username, password } = body;
  if (!isString(username) || !isString(password) || username.length > 30 || password.length > 128 || !password) {
    return { errors: ['Username and password are required.'] };
  }
  return { value: { username: username.trim().toLowerCase(), password } };
};
