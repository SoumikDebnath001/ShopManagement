// Indian mobile numbers only: exactly 10 digits, starting with 6, 7, 8 or 9.
// Stored as the bare 10 digits. Spaces, dashes and brackets are ignored, and a
// leading +91 / 91 / 0 is accepted and removed, so "+91 98765-43210" → "9876543210".

const INDIAN_MOBILE = /^[6-9][0-9]{9}$/;

export const PHONE_ERROR = 'Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8 or 9).';

export const normalizePhone = (value) => {
  if (typeof value !== 'string') return null;
  let digits = value.replace(/[\s()-]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return INDIAN_MOBILE.test(digits) ? digits : null;
};
