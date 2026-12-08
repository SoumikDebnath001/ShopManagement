import mongoose from 'mongoose';
import billModel from '../Models/bill.model.js';
import productModel from '../Models/product.model.js';
import { nextNumber } from '../Models/counter.model.js';
import { isId } from '../utils/catalogValidate.js';
import {
  actorOf,
  belowCost,
  discountFromSellingPrice,
  lineTotals,
  money,
  outOfStock,
  priceItems,
  readLineDiscount,
  resolveLineDiscount,
  returnStock,
  sumLines,
  takeStock,
} from '../utils/billing.js';
import { periodRange } from './dashboard.controller.js';

const bad = (res, message, code = 'VALIDATION_ERROR') => res.status(400).json({ code, message });
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Optional customer name: a string up to 80 chars; empty / missing = walk-in.
const readName = (v) => {
  if (v === undefined || v === null) return { value: undefined };
  if (typeof v !== 'string') return { error: 'Customer name must be text.' };
  if (v.trim().length > 80) return { error: 'Customer name must be at most 80 characters.' };
  return { value: v.trim() || undefined };
};

// POST /api/{admin|employee}/bills
// Body: { items: [{ product, qty, discount? | sellingPrice? }], customerName? }
// A fully paid sale: prices come from the database, stock is reduced, and each
// item's discount (₹) can never exceed that product's max-discount %.
export const createBill = async (req, res, next) => {
  try {
    const { items, customerName } = req.body ?? {};
    const name = readName(customerName);
    if (name.error) return bad(res, name.error);

    const priced = await priceItems(items, { showCost: req.auth.role === 'admin' });
    if (priced.error) return bad(res, priced.error, priced.code);

    const short = await takeStock(priced.lines);
    if (short) return outOfStock(res, short);

    try {
      const bill = await billModel.create({
        number: await nextNumber('bill'),
        customerName: name.value,
        items: priced.lines,
        subtotal: priced.subtotal,
        discount: priced.discount,
        total: priced.total,
        createdBy: await actorOf(req),
      });
      res.status(201).json({ message: `Bill #${bill.number} saved.`, bill: bill.toJSON() });
    } catch (error) {
      await returnStock(priced.lines); // not saved: give the stock back
      throw error;
    }
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/bills?from=YYYY-MM-DD&to=YYYY-MM-DD&createdBy=<userId>&status=paid|due
// Newest first. `from` / `to` are whole shop days, both included.
export const listBills = async (req, res, next) => {
  try {
    const { from, to, createdBy } = req.query;
    const filter = {};
    const range = {};
    if (typeof from === 'string' && DATE.test(from)) range.$gte = periodRange('day', from).start;
    if (typeof to === 'string' && DATE.test(to)) range.$lt = periodRange('day', to).end;
    if (range.$gte && range.$lt && range.$gte >= range.$lt) return bad(res, '"From" date must be on or before "To" date.');
    if (Object.keys(range).length) filter.createdAt = range;
    if (req.query.status === 'paid' || req.query.status === 'due') filter.status = req.query.status;
    if (req.auth.role === 'employee') {
      filter['createdBy.user'] = req.auth.userId; // employees see only bills they created
    } else if (createdBy !== undefined && createdBy !== '') {
      if (!isId(createdBy)) return bad(res, 'Invalid creator.');
      filter['createdBy.user'] = createdBy;
    }

    // Range operators are built here, not taken from the request, so they are safe
    // to pass through the global sanitizeFilter as trusted.
    if (filter.createdAt) filter.createdAt = mongoose.trusted(filter.createdAt);
    // Aggregations don't convert text ids, so the summary gets a real ObjectId.
    const match = { ...filter };
    if (match['createdBy.user']) match['createdBy.user'] = new mongoose.Types.ObjectId(match['createdBy.user']);

    const [bills, summary] = await Promise.all([
      billModel
        .find(filter)
        .select('number customerName total status due createdBy createdAt')
        .sort({ createdAt: -1 })
        .limit(500),
      billModel.aggregate([
        { $match: match },
        { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$total' } } },
      ]),
    ]);
    res.json({
      bills: bills.map((b) => b.toJSON()),
      summary: { count: summary[0]?.count ?? 0, total: money(summary[0]?.total ?? 0) },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/bills/:id  ·  GET /api/employee/bills/:id (own bills only)
export const getBill = async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return bad(res, 'Invalid bill id.', 'INVALID_ID');
    const bill = await billModel.findOne({
      _id: req.params.id,
      ...(req.auth.role === 'employee' && { 'createdBy.user': req.auth.userId }),
    });
    if (!bill) return res.status(404).json({ code: 'NOT_FOUND', message: 'Bill not found.' });
    res.json({ bill: bill.toJSON() });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/bills/:id   (admin only)
// Body: any of { customerName, items: [{ product, qty, discount?, sellingPrice? }] }
// `items` changes quantity / discount of products already on the bill (qty 0
// removes a line); stock is adjusted by the difference. Prices stay as billed.
export const updateBill = async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return bad(res, 'Invalid bill id.', 'INVALID_ID');
    const { customerName, items } = req.body ?? {};
    if (customerName === undefined && items === undefined) return bad(res, 'Nothing to update.');

    const bill = await billModel.findById(req.params.id);
    if (!bill) return res.status(404).json({ code: 'NOT_FOUND', message: 'Bill not found.' });

    const name = readName(customerName);
    if (name.error) return bad(res, name.error);

    // A bill still on due is tied to the due's amounts: only its name may change
    // until the due is fully paid.
    if (bill.status === 'due' && items !== undefined) {
      return bad(res, 'This bill is on a pending due. Items and discount can be changed once the due is fully paid.', 'ON_DUE');
    }

    // ---- new quantities
    let newLines = bill.items.map((l) => l.toObject());
    const stockDiff = []; // + = take more from stock, − = give back
    if (items !== undefined) {
      if (!Array.isArray(items)) return bad(res, '`items` must be a list.');
      const wanted = new Map();
      for (const it of items) {
        if (!isId(it?.product) || !Number.isInteger(it?.qty) || it.qty < 0 || it.qty > 100000) {
          return bad(res, 'Each item needs a product and a whole-number quantity (0 removes it).');
        }
        wanted.set(String(it.product), it);
      }
      for (const id of wanted.keys()) {
        if (!newLines.some((l) => String(l.product) === id)) return bad(res, 'Only products already on the bill can be changed.');
      }
      const next = [];
      for (const l of newLines) {
        const w = wanted.get(String(l.product));
        const qty = w ? w.qty : l.qty;
        if (qty !== l.qty && !l.custom) stockDiff.push({ product: l.product, name: l.name, qty: qty - l.qty });
        if (qty === 0) continue;
        const line = { ...l, qty };
        // Price: a selling price or discount sent now; otherwise keep the old
        // selling price, or the old discount kept within the new maximum.
        let d;
        if (w && (w.sellingPrice !== undefined || w.discount !== undefined)) d = resolveLineDiscount(w, line);
        else if (l.sellingPrice !== undefined && l.sellingPrice !== null) d = discountFromSellingPrice(l.sellingPrice, line);
        else {
          const maxNow = money((line.price * qty * (line.maxDiscountPct || 0)) / 100);
          d = readLineDiscount(Math.min(l.discount || 0, maxNow), line);
        }
        if (d.error) return bad(res, d.error, d.code);
        next.push(lineTotals(line, d.value, d.sellingPrice));
      }
      newLines = next;
      if (!newLines.length) return bad(res, 'A bill must keep at least one item.');

      // Never below the buying price (products that still exist).
      const ids = newLines.filter((l) => !l.custom).map((l) => l.product);
      const costs = ids.length
        ? await productModel.find({ _id: mongoose.trusted({ $in: ids }) }).select('+costPrice').lean()
        : [];
      for (const l of newLines) {
        const c = costs.find((p) => String(p._id) === String(l.product));
        const below = c && belowCost(l, c.costPrice, true);
        if (below) return bad(res, below.error, below.code);
      }
    }

    const totals = sumLines(newLines);

    // ---- stock: take what was added, give back what was removed
    const more = stockDiff.filter((d) => d.qty > 0);
    const less = stockDiff.filter((d) => d.qty < 0).map((d) => ({ ...d, qty: -d.qty }));
    const short = await takeStock(more);
    if (short) return outOfStock(res, short);

    try {
      if (customerName !== undefined) bill.customerName = name.value;
      if (items !== undefined) {
        bill.items = newLines;
        bill.subtotal = totals.subtotal;
        bill.discount = totals.discount;
        bill.total = totals.total;
      }
      bill.edits.push({ by: await actorOf(req), at: new Date() });
      await bill.save();
    } catch (error) {
      await returnStock(more);
      throw error;
    }
    await returnStock(less);
    res.json({ message: `Bill #${bill.number} updated.`, bill: bill.toJSON() });
  } catch (error) {
    next(error);
  }
};
