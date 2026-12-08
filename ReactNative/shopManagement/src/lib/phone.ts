// Indian mobile numbers only: exactly 10 digits, starting with 6, 7, 8 or 9.
// Same rule as the backend (Backend/src/utils/phone.js).
export const INDIAN_MOBILE = /^[6-9][0-9]{9}$/;

export const PHONE_ERROR = 'Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8 or 9).';

export const isValidPhone = (v: string) => INDIAN_MOBILE.test(v);

/** Keeps only digits and drops a pasted +91 / 0 prefix, max 10 digits. */
export const toPhoneDigits = (input: string) => {
  let d = input.replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('91')) d = d.slice(2);
  else if (d.length > 10 && d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
};

/** "9876543210" → "+91 98765 43210" for display. */
export const formatPhone = (v?: string | null) =>
  v && v.length === 10 ? `+91 ${v.slice(0, 5)} ${v.slice(5)}` : (v ?? '');
