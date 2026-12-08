import mongoose from 'mongoose';

// Input checks for categories, sub-categories and products. Values must be
// plain strings / numbers, never objects, so nothing can smuggle in a query operator.

const isString = (v) => typeof v === 'string';
// Product code: a scanned barcode (EAN, UPC, Code128, QR…) or a code typed by hand.
// Any visible ASCII character, no spaces, up to 64 characters.
const SKU = /^[\x21-\x7E]{1,64}$/;

// Codes are compared case-insensitively, so "abc-1" and "ABC-1" count as the same code.
export const normalizeSku = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : '');
export const isValidSku = (v) => SKU.test(normalizeSku(v));

export const isId = (v) => isString(v) && mongoose.isValidObjectId(v);

export const checkName = (name, label = 'Name', max = 60) => {
  if (!isString(name) || !name.trim()) return `${label} is required.`;
  if (name.trim().length > max) return `${label} must be at most ${max} characters.`;
  return null;
};

// Accepts numbers or numeric strings ("12.5"). Returns NaN for anything else.
const toNumber = (v) => {
  if (typeof v === 'number') return v;
  if (isString(v) && v.trim() !== '') return Number(v);
  return NaN;
};

const checkAmount = (v, label, { max = 10_000_000, integer = false } = {}) => {
  const n = toNumber(v);
  if (!Number.isFinite(n)) return { error: `${label} must be a number.` };
  if (n < 0) return { error: `${label} cannot be negative.` };
  if (n > max) return { error: `${label} must be at most ${max}.` };
  if (integer && !Number.isInteger(n)) return { error: `${label} must be a whole number.` };
  return { value: integer ? n : Math.round(n * 100) / 100 };
};

// Full product for create; with `partial`, only the fields that were sent.
// `noCost`: an employee is adding it, so the actual (buying) price is neither
// asked for nor accepted.
export const validateProduct = (body = {}, { partial = false, noCost = false } = {}) => {
  const errors = [];
  const value = {};
  const has = (k) => body[k] !== undefined;
  const need = (k) => !partial || has(k);

  if (need('name')) {
    const err = checkName(body.name, 'Product name', 120);
    if (err) errors.push(err);
    else value.name = body.name.trim();
  }
  for (const [key, label] of [
    ['category', 'Category'],
    ['subCategory', 'Sub-category'],
  ]) {
    if (need(key)) {
      if (!isId(body[key])) errors.push(`${label} is required.`);
      else value[key] = body[key];
    }
  }
  if (has('sku')) {
    if (body.sku === null || (isString(body.sku) && !body.sku.trim())) value.sku = null; // clear it
    else if (!isValidSku(body.sku)) errors.push('Code must be 1-64 characters with no spaces.');
    else value.sku = normalizeSku(body.sku);
  }

  const amounts = [
    ['price', 'Selling price', {}],
    ['discount', 'Max discount', { max: 100 }],
    ['costPrice', 'Actual price', {}],
    ['stock', 'Stock', { integer: true, max: 1_000_000_000 }],
  ];
  for (const [key, label, opts] of amounts) {
    if (noCost && key === 'costPrice') continue;
    const optional = key === 'discount' || key === 'stock';
    if (!has(key)) {
      if (!partial && !optional) errors.push(`${label} is required.`);
      continue;
    }
    const { error, value: n } = checkAmount(body[key], label, opts);
    if (error) errors.push(error);
    else value[key] = n;
  }

  if (partial && !errors.length && !Object.keys(value).length) errors.push('Nothing to update.');
  return errors.length ? { errors } : { value };
};
