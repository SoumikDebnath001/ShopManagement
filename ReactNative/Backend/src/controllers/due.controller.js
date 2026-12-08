import customerModel from '../Models/customer.model.js';
import billModel from '../Models/bill.model.js';
import { nextNumber } from '../Models/counter.model.js';
import dueModel from '../Models/due.model.js';
import { isId } from '../utils/catalogValidate.js';
import { actorOf, money, outOfStock, priceItems, returnStock, takeStock } from '../utils/billing.js';
import { normalizePhone, PHONE_ERROR } from '../utils/phone.js';

const bad = (res, message, code = 'VALIDATION_ERROR') => res.status(400).json({ code, message });


const checkName = (name) => {
  if (typeof name !== 'string' || !name.trim()) return 'Customer name is required.';
  if (name.trim().length > 80) return 'Customer name must be at most 80 characters.';
  return null;
};

const checkNote = (note) =>
  note === undefined || note === null || (typeof note === 'string' && note.length <= 200)
    ? null
    : 'Note must be at most 200 characters.';

const withCustomer = (query) => query.populate('customer', 'name phone');

// ============================================================================ Customers

// GET /api/{admin|employee}/customers/by-phone/:phone
// Returning customer lookup used by the Due pop-up: the customer and what they owe now.
export const findCustomerByPhone = async (req, res, next) => {
  try {
    const phone = normalizePhone(req.params.phone);
    if (!phone) return bad(res, PHONE_ERROR);
    const customer = await customerModel.findOne({ phone });
    if (!customer) return res.status(404).json({ code: 'NOT_FOUND', message: 'No customer with this phone.' });
    const open = await dueModel.findOne({ customer: customer._id, status: 'open' }).select('total paid');
    res.json({ customer: customer.toJSON(), openBalance: open ? money(open.total - open.paid) : 0 });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/customers/:id  { name?, phone? }   (phone: "" or null removes it)
export const updateCustomer = async (req, res, next) => {
  try {
    const { name, phone } = req.body ?? {};
    if (name === undefined && phone === undefined) return bad(res, 'Nothing to update.');
    if (!isId(req.params.id)) return bad(res, 'Invalid customer id.', 'INVALID_ID');
    const customer = await customerModel.findById(req.params.id);
    if (!customer) return res.status(404).json({ code: 'NOT_FOUND', message: 'Customer not found.' });

    if (name !== undefined) {
      const err = checkName(name);
      if (err) return bad(res, err);
      customer.name = name.trim();
    }
    if (phone !== undefined) {
      if (phone === null || phone === '') customer.phone = undefined;
      else {
        const p = normalizePhone(phone);
        if (!p) return bad(res, PHONE_ERROR);
        customer.phone = p;
      }
    }
    await customer.save();
    res.json({ message: 'Customer updated.', customer: customer.toJSON() });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ code: 'DUPLICATE', message: 'Another customer already has this phone number.' });
    }
    next(error);
  }
};

// ============================================================================ Create / add to a due

// POST /api/{admin|employee}/dues
// Body: { customer: { name, phone? }, items: [{ product, qty }], note? }
// Adds the bill to the customer's open due, or opens a new one. Prices come from
// the database (never from the app) and the stock is reduced.
export const createDue = async (req, res, next) => {
  try {
    const { customer: c = {}, items, note } = req.body ?? {};

    // ---- validate input
    const nameErr = checkName(c.name);
    if (nameErr) return bad(res, nameErr);
    const phoneGiven = !(c.phone === undefined || c.phone === null || c.phone === '');
    const phone = phoneGiven ? normalizePhone(c.phone) : null;
    if (phoneGiven && !phone) return bad(res, PHONE_ERROR);
    const noteErr = checkNote(note);
    if (noteErr) return bad(res, noteErr);
    // ---- price the bill from the database, then take the stock
    const priced = await priceItems(items, { showCost: req.auth.role === 'admin' });
    if (priced.error) return bad(res, priced.error, priced.code);
    const { lines, total: amount } = priced;
    const short = await takeStock(lines);
    if (short) return outOfStock(res, short);

    try {
      // ---- customer: found by phone, otherwise created
      let customer;
      if (phone) {
        customer = await customerModel.findOneAndUpdate(
          { phone },
          { $setOnInsert: { name: c.name.trim(), phone } },
          { upsert: true, returnDocument: 'after' }
        );
      } else {
        customer = await customerModel.create({ name: c.name.trim() });
      }

      // ---- add to the open due, or open a new one (atomic upsert; the unique
      // index guarantees only one open due per customer)
      const by = await actorOf(req);
      const billNumber = await nextNumber('bill');
      const entry = { amount, items: lines, note: note?.trim() || undefined, by, billNumber };
      let due;
      try {
        due = await dueModel.findOneAndUpdate(
          { customer: customer._id, status: 'open' },
          { $push: { entries: entry }, $inc: { total: amount } },
          { upsert: true, returnDocument: 'after', runValidators: true }
        );
      } catch (error) {
        if (error?.code !== 11000) throw error;
        // Two bills for a new customer raced: the other created the due, so add to it.
        due = await dueModel.findOneAndUpdate(
          { customer: customer._id, status: 'open' },
          { $push: { entries: entry }, $inc: { total: amount } },
          { returnDocument: 'after' }
        );
      }

      // ---- the bill for this sale: shows the customer's name, "Due" and the due id
      let bill;
      try {
        bill = await billModel.create({
          number: billNumber,
          customerName: customer.name,
          items: lines,
          subtotal: priced.subtotal,
          discount: priced.discount,
          total: amount,
          status: 'due',
          due: due._id,
          createdBy: by,
        });
      } catch (error) {
        // Undo the due entry so the due and the bills never disagree.
        await dueModel.updateOne({ _id: due._id }, { $pull: { entries: { billNumber } }, $inc: { total: -amount } });
        throw error;
      }

      const full = await withCustomer(dueModel.findById(due._id));
      res.status(201).json({ message: 'Due added.', amount, due: full.toJSON(), bill: bill.toJSON() });
    } catch (error) {
      await returnStock(lines); // the sale did not go through: give the stock back
      throw error;
    }
  } catch (error) {
    next(error);
  }
};

// ============================================================================ Admin: view and update

// Summary for lists: no item details.
const LIST_FIELDS = 'customer status total paid clearedAt createdAt updatedAt';

// GET /api/admin/dues?status=open|cleared
export const listDues = async (req, res, next) => {
  try {
    const status = req.query.status === 'cleared' ? 'cleared' : 'open';
    const dues = await withCustomer(
      dueModel
        .find({ status })
        .select(LIST_FIELDS)
        .sort(status === 'open' ? { updatedAt: -1 } : { clearedAt: -1 })
        .limit(1000)
    );
    const open = status === 'open' ? dues : await dueModel.find({ status: 'open' }).select('total paid');
    const outstanding = money(open.reduce((s, d) => s + d.total - d.paid, 0));
    res.json({ dues: dues.map((d) => d.toJSON()), outstanding });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/dues/:id   (full detail: entries with items, payments)
export const getDue = async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return bad(res, 'Invalid due id.', 'INVALID_ID');
    const due = await withCustomer(dueModel.findById(req.params.id));
    if (!due) return res.status(404).json({ code: 'NOT_FOUND', message: 'Due not found.' });
    res.json({ due: due.toJSON() });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/dues/:id/payments  { amount, note? }
// Records money received. When the balance reaches zero the due is cleared and
// moves to history. A payment can never be more than what is owed.
export const addPayment = async (req, res, next) => {
  try {
    const amount = money(Number(req.body?.amount));
    if (!Number.isFinite(amount) || amount <= 0) return bad(res, 'Enter an amount greater than 0.');
    const noteErr = checkNote(req.body?.note);
    if (noteErr) return bad(res, noteErr);
    if (!isId(req.params.id)) return bad(res, 'Invalid due id.', 'INVALID_ID');

    const due = await dueModel.findById(req.params.id);
    if (!due) return res.status(404).json({ code: 'NOT_FOUND', message: 'Due not found.' });
    if (due.status !== 'open') return bad(res, 'This due is already fully paid.', 'ALREADY_CLEARED');
    const balance = money(due.total - due.paid);
    if (amount > balance) return bad(res, `Payment is more than the balance (${balance}).`, 'OVERPAYMENT');

    const newPaid = money(due.paid + amount);
    const cleared = newPaid >= due.total;
    // Only succeeds if nobody else changed the due meanwhile (paid and total unchanged).
    const updated = await dueModel.findOneAndUpdate(
      { _id: due._id, status: 'open', paid: due.paid, total: due.total },
      {
        $push: { payments: { amount, note: req.body?.note?.trim() || undefined, by: await actorOf(req) } },
        $set: { paid: newPaid, ...(cleared && { status: 'cleared', clearedAt: new Date() }) },
      },
      { returnDocument: 'after' }
    );
    if (!updated) {
      return res.status(409).json({ code: 'CHANGED', message: 'This due just changed. Refresh and try again.' });
    }
    // Fully paid: its bills are now paid, and the due id is removed from them.
    if (cleared) {
      await billModel.updateMany({ due: updated._id, status: 'due' }, { $set: { status: 'paid' }, $unset: { due: 1 } });
    }
    const full = await withCustomer(dueModel.findById(updated._id));
    res.json({ message: cleared ? 'Fully paid. Moved to history.' : 'Payment recorded.', due: full.toJSON() });
  } catch (error) {
    next(error);
  }
};

// Note: there is deliberately NO delete route for dues.
