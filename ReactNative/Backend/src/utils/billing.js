import mongoose from 'mongoose';
import adminModel from '../Models/admin.model.js';
import employeeModel from '../Models/employee.model.js';
import productModel from '../Models/product.model.js';
import { isId } from './catalogValidate.js';

// Shared by bills and dues: pricing items from the database, taking and giving
// back stock, and recording who did something.

export const money = (n) => Math.round(n * 100) / 100;
export const MAX_ITEMS = 200;

// Records who did the action, with their username for display in the history.
export const actorOf = async (req) => {
  const Model = req.auth.role === 'admin' ? adminModel : employeeModel;
  const account = await Model.findById(req.auth.userId).select('username').lean();
  return { role: req.auth.role, user: req.auth.userId, username: account?.username };
};

// Discount (₹) given on one line: optional, 0 or more, at most the product's
// max-discount % of the line. Returns { value } or { error, code }.
export const readLineDiscount = (v, line) => {
  if (v === undefined || v === null || v === '') return { value: 0 };
  const n = money(Number(v));
  if (!Number.isFinite(n) || n < 0) return { error: 'Discount must be 0 or more.' };
  const max = money((line.price * line.qty * (line.maxDiscountPct || 0)) / 100);
  if (n > max) {
    return {
      error: max > 0 ? `Discount on “${line.name}” can be at most ${max}.` : `“${line.name}” can't be discounted.`,
      code: 'DISCOUNT_TOO_HIGH',
    };
  }
  return { value: n };
};

// Selling price per unit set at the counter: replaces the product price and any
// discount. It can't be above the product price or below its lowest allowed
// price (price minus the max discount). Returns { value: discount } or { error }.
export const discountFromSellingPrice = (v, line) => {
  const sp = money(Number(v));
  if (!Number.isFinite(sp) || sp <= 0) return { error: `Selling price of “${line.name}” must be more than 0.` };
  if (sp > line.price) return { error: `Selling price of “${line.name}” can't be above ${line.price}.` };
  const res = readLineDiscount(money((line.price - sp) * line.qty), line);
  if (res.error) {
    const min = money(line.price * (1 - (line.maxDiscountPct || 0) / 100));
    return { error: `Selling price of “${line.name}” can't be below ${min}.`, code: 'PRICE_TOO_LOW' };
  }
  return { value: res.value, sellingPrice: sp };
};

const given = (v) => !(v === undefined || v === null || v === '');

// Works out one line's discount from what the app sent: a selling price wins,
// otherwise a ₹ discount. Returns { value, sellingPrice? } or { error }.
export const resolveLineDiscount = (input, line) =>
  given(input.sellingPrice) ? discountFromSellingPrice(input.sellingPrice, line) : readLineDiscount(input.discount, line);

// Builds a line's totals from price, qty and discount.
export const lineTotals = (line, discount, sellingPrice) => {
  const out = { ...line, discount, total: money(line.price * line.qty - discount) };
  if (sellingPrice !== undefined) out.sellingPrice = sellingPrice;
  else delete out.sellingPrice;
  return out;
};

// Bill totals from its lines: subtotal (before discounts), discount, total.
export const sumLines = (lines) => {
  const subtotal = money(lines.reduce((s, l) => s + l.price * l.qty, 0));
  const discount = money(lines.reduce((s, l) => s + (l.discount || 0), 0));
  return { subtotal, discount, total: money(subtotal - discount) };
};

/**
 * Turns [{ product, qty, discount?, sellingPrice? }] from the app into priced lines using the
 * DATABASE prices (never prices sent by the app). Each line's discount (₹) is
 * checked against that product's max-discount %.
 * Returns { error, code? } or { lines, subtotal, discount, total }.
 */
export const priceItems = async (items, { showCost = false } = {}) => {
  if (!Array.isArray(items) || !items.length) return { error: 'The bill has no items.' };
  if (items.length > MAX_ITEMS) return { error: `A bill can have at most ${MAX_ITEMS} items.` };

  const wanted = new Map(); // product id → { qty, discount }
  const customs = []; // custom items
  const order = []; // line order as sent: product ids and custom items
  for (const it of items) {
    if (it?.custom === true) {
      const c = readCustom(it);
      if (c.error) return c;
      customs.push(c);
      order.push(c);
      continue;
    }
    if (!isId(it?.product) || !Number.isInteger(it?.qty) || it.qty < 1 || it.qty > 100000) {
      return { error: 'Each item needs a product and a whole-number quantity.' };
    }
    if (wanted.has(it.product)) return { error: 'Each product can appear only once in a bill.' };
    wanted.set(it.product, { qty: it.qty, discount: it.discount, sellingPrice: it.sellingPrice });
    order.push(it.product);
  }

  const products = wanted.size
    ? await productModel.find({ _id: mongoose.trusted({ $in: [...wanted.keys()] }) }).select('+costPrice')
    : [];
  if (products.length !== wanted.size) return { error: 'Some products in the bill no longer exist.' };

  const byOrder = new Map(); // order entry → priced line

  for (const p of products) {
    const w = wanted.get(String(p._id));
    const base = {
      product: p._id,
      name: p.name,
      sku: p.sku,
      price: p.price,
      qty: w.qty,
      maxDiscountPct: p.discount || 0, // the product's max discount at billing time
    };
    const d = resolveLineDiscount(w, base);
    if (d.error) return d;
    const line = lineTotals(base, d.value, d.sellingPrice);
    const below = belowCost(line, p.costPrice, showCost);
    if (below) return below;
    byOrder.set(String(p._id), line);
  }
  for (const c of customs) {
    const base = {
      product: new mongoose.Types.ObjectId(), // line id only
      custom: true,
      name: c.name,
      price: c.price,
      qty: c.qty,
      maxDiscountPct: 100, // any discount up to the whole line
    };
    const d = readLineDiscount(c.discount, base);
    if (d.error) return d;
    byOrder.set(c, lineTotals(base, d.value));
  }
  // Keep the order the items were added in.
  const lines = order.map((o) => byOrder.get(o));
  return { lines, ...sumLines(lines) };
};

/**
 * A product may never be sold below what the shop paid for it: the line total
 * must be at least buying price × quantity. Returns { error, code } or null.
 * The buying price is only named to the admin (`showCost`); employees never see it.
 */
export const belowCost = (line, costPrice, showCost) => {
  if (line.custom || !(costPrice > 0)) return null;
  if (line.total + 1e-9 >= money(costPrice * line.qty)) return null;
  const unit = money(line.total / line.qty);
  return {
    code: 'BELOW_COST',
    error: showCost
      ? `“${line.name}” can't be sold at ${unit} each: below its buying price of ${costPrice}. Lower the discount.`
      : `“${line.name}” can't be sold this cheap. Lower the discount or raise the selling price.`,
  };
};

// A custom item typed at the counter (e.g. "Pen" at ₹5): name, price per item,
// quantity and an optional ₹ discount. It is billed but never added to products.
const readCustom = (it) => {
  const name = typeof it.name === 'string' ? it.name.trim() : '';
  if (!name) return { error: 'A custom item needs a name.' };
  if (name.length > 80) return { error: 'Custom item name must be at most 80 characters.' };
  const price = money(Number(it.price));
  if (!Number.isFinite(price) || price <= 0 || price > 10_000_000) return { error: `Enter a valid price for “${name}”.` };
  if (!Number.isInteger(it.qty) || it.qty < 1 || it.qty > 100000) return { error: `Enter a whole-number quantity for “${name}”.` };
  return { name, price, qty: it.qty, discount: it.discount };
};

// Takes stock for every line, or none: if any line is short, what was taken is
// put back and that line is returned.
export const takeStock = async (lines) => {
  const todo = lines.filter((l) => l.qty > 0 && !l.custom); // custom items have no stock
  // Every line is its own atomic "take only if enough is left" update; they run
  // in parallel (a 200-line bill takes ~0.1 s instead of ~1 s).
  const results = await Promise.all(
    todo.map((line) =>
      productModel
        .updateOne({ _id: line.product, stock: mongoose.trusted({ $gte: line.qty }) }, { $inc: { stock: -line.qty } })
        .then((r) => r.modifiedCount === 1)
    )
  );
  const short = todo.find((_, i) => !results[i]);
  if (short) {
    await returnStock(todo.filter((_, i) => results[i])); // all or nothing: give back what was taken
    return short;
  }
  return null;
};

export const returnStock = (lines) =>
  Promise.all(
    lines.filter((l) => l.qty > 0 && !l.custom).map((l) => productModel.updateOne({ _id: l.product }, { $inc: { stock: l.qty } }))
  );

export const outOfStock = async (res, line) => {
  const p = await productModel.findById(line.product).select('stock').lean();
  return res.status(409).json({
    code: 'OUT_OF_STOCK',
    message: `Not enough stock for “${line.name}” (only ${p?.stock ?? 0} left).`,
  });
};
