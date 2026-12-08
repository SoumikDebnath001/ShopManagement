import vendorModel from '../Models/vendor.model.js';
import { actorOf, money } from '../utils/billing.js';
import { isId } from '../utils/catalogValidate.js';
import { normalizePhone, PHONE_ERROR } from '../utils/phone.js';

const bad = (res, message, code = 'VALIDATION_ERROR') => res.status(400).json({ code, message });
const notFound = (res) => res.status(404).json({ code: 'NOT_FOUND', message: 'Vendor not found.' });
const given = (v) => !(v === undefined || v === null || v === '');

const readName = (v) => {
  if (typeof v !== 'string' || !v.trim()) return { error: 'Vendor name is required.' };
  if (v.trim().length > 80) return { error: 'Vendor name must be at most 80 characters.' };
  return { value: v.trim() };
};
const readPhone = (v) => {
  if (!given(v)) return { value: null };
  const p = normalizePhone(v);
  return p ? { value: p } : { error: PHONE_ERROR };
};
const readAmount = (v, { allowZero = false } = {}) => {
  const n = money(Number(v));
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0) || n > 100_000_000) {
    return { error: allowZero ? 'Due must be 0 or more.' : 'Enter an amount more than 0.' };
  }
  return { value: n };
};
const readNote = (v) => {
  if (!given(v)) return { value: undefined };
  if (typeof v !== 'string' || v.trim().length > 200) return { error: 'Note must be text up to 200 characters.' };
  return { value: v.trim() || undefined };
};

// GET /api/admin/vendors  → list (without history) and the total owed to all vendors.
export const listVendors = async (_req, res, next) => {
  try {
    const vendors = await vendorModel.find().select('-transactions').sort({ due: -1, name: 1 }).lean();
    const totalDue = money(vendors.reduce((s, v) => s + (v.due || 0), 0));
    res.json({ vendors, totalDue });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/vendors/:id  → with full history, newest first.
export const getVendor = async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return bad(res, 'Invalid vendor id.', 'INVALID_ID');
    const vendor = await vendorModel.findById(req.params.id);
    if (!vendor) return notFound(res);
    const json = vendor.toJSON();
    json.transactions.reverse();
    res.json({ vendor: json });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/vendors  { name, phone?, due? }
export const createVendor = async (req, res, next) => {
  try {
    const { name, phone, due, note } = req.body ?? {};
    const n = readName(name);
    if (n.error) return bad(res, n.error);
    const p = readPhone(phone);
    if (p.error) return bad(res, p.error);
    const d = given(due) ? readAmount(due, { allowZero: true }) : { value: 0 };
    if (d.error) return bad(res, d.error);
    const nt = readNote(note);
    if (nt.error) return bad(res, nt.error);

    const vendor = await vendorModel.create({
      name: n.value,
      ...(p.value && { phone: p.value }),
      due: d.value,
      transactions: d.value
        ? [{ type: 'due', amount: d.value, note: nt.value ?? 'Opening due', balanceAfter: d.value, by: await actorOf(req) }]
        : [],
    });
    res.status(201).json({ message: 'Vendor added.', vendor: vendor.toJSON() });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/vendors/:id  { name?, phone? }  (phone null/"" removes it)
// The due changes only through payments / added dues, so it is always explained.
export const updateVendor = async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return bad(res, 'Invalid vendor id.', 'INVALID_ID');
    const { name, phone } = req.body ?? {};
    if (name === undefined && phone === undefined) return bad(res, 'Nothing to update.');
    const $set = {};
    const $unset = {};
    if (name !== undefined) {
      const n = readName(name);
      if (n.error) return bad(res, n.error);
      $set.name = n.value;
    }
    if (phone !== undefined) {
      const p = readPhone(phone);
      if (p.error) return bad(res, p.error);
      if (p.value) $set.phone = p.value;
      else $unset.phone = 1;
    }
    const vendor = await vendorModel.findByIdAndUpdate(
      req.params.id,
      { ...(Object.keys($set).length && { $set }), ...(Object.keys($unset).length && { $unset }) },
      { returnDocument: 'after', runValidators: true }
    );
    if (!vendor) return notFound(res);
    const json = vendor.toJSON();
    json.transactions.reverse();
    res.json({ message: 'Vendor updated.', vendor: json });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/admin/vendors/:id  (removes the vendor and its history)
export const deleteVendor = async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return bad(res, 'Invalid vendor id.', 'INVALID_ID');
    const vendor = await vendorModel.findByIdAndDelete(req.params.id);
    if (!vendor) return notFound(res);
    res.json({ message: `Vendor “${vendor.name}” deleted.` });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/vendors/:id/transactions  { type: 'payment' | 'due', amount, note? }
// A payment can't be more than what is owed. Updates are atomic, so two
// payments at once can never take the due below zero.
export const addVendorTransaction = async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return bad(res, 'Invalid vendor id.', 'INVALID_ID');
    const { type, amount, note } = req.body ?? {};
    if (type !== 'payment' && type !== 'due') return bad(res, 'Type must be "payment" or "due".');
    const a = readAmount(amount);
    if (a.error) return bad(res, a.error);
    const nt = readNote(note);
    if (nt.error) return bad(res, nt.error);

    const current = await vendorModel.findById(req.params.id).select('due name').lean();
    if (!current) return notFound(res);
    const sign = type === 'payment' ? -1 : 1;
    if (type === 'payment' && a.value > current.due + 1e-9) {
      return bad(res, `Payment can't be more than the due (${current.due}).`, 'OVERPAYMENT');
    }
    const balanceAfter = money(current.due + sign * a.value);
    const vendor = await vendorModel.findOneAndUpdate(
      { _id: current._id, due: current.due }, // only if nobody changed it meanwhile
      {
        $set: { due: balanceAfter },
        $push: { transactions: { type, amount: a.value, note: nt.value, balanceAfter, by: await actorOf(req) } },
      },
      { returnDocument: 'after' }
    );
    if (!vendor) return res.status(409).json({ code: 'CHANGED', message: 'This vendor just changed. Refresh and try again.' });
    const json = vendor.toJSON();
    json.transactions.reverse();
    res.status(201).json({
      message: type === 'payment' ? (balanceAfter === 0 ? 'Paid in full.' : 'Payment added.') : 'Due added.',
      vendor: json,
    });
  } catch (error) {
    next(error);
  }
};

