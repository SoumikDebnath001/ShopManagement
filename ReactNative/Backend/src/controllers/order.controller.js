import orderModel from '../Models/order.model.js';
import { actorOf } from '../utils/billing.js';
import { isId } from '../utils/catalogValidate.js';
import { normalizePhone, PHONE_ERROR } from '../utils/phone.js';

const bad = (res, message, code = 'VALIDATION_ERROR') => res.status(400).json({ code, message });
const notFound = (res) => res.status(404).json({ code: 'NOT_FOUND', message: 'Order not found.' });
const given = (v) => !(v === undefined || v === null || v === '');

const readDetails = (v) => {
  if (typeof v !== 'string' || !v.trim()) return { error: 'Write what the customer ordered.' };
  if (v.trim().length > 2000) return { error: 'Order details must be at most 2000 characters.' };
  return { value: v.trim() };
};
const readName = (v) => {
  if (!given(v)) return { value: null };
  if (typeof v !== 'string' || v.trim().length > 80) return { error: 'Customer name must be at most 80 characters.' };
  return { value: v.trim() || null };
};
const readPhone = (v) => {
  if (!given(v)) return { value: null };
  const p = normalizePhone(v);
  return p ? { value: p } : { error: PHONE_ERROR };
};

// GET /api/{role}/orders?status=pending|completed
export const listOrders = async (req, res, next) => {
  try {
    const status = req.query.status === 'completed' ? 'completed' : 'pending';
    const [orders, pending, completed] = await Promise.all([
      orderModel
        .find({ status })
        .sort(status === 'completed' ? { completedAt: -1 } : { createdAt: -1 })
        .limit(500),
      orderModel.countDocuments({ status: 'pending' }),
      orderModel.countDocuments({ status: 'completed' }),
    ]);
    res.json({ orders: orders.map((o) => o.toJSON()), counts: { pending, completed } });
  } catch (error) {
    next(error);
  }
};

// POST /api/{role}/orders  { details, customerName?, customerPhone? }
export const createOrder = async (req, res, next) => {
  try {
    const { details, customerName, customerPhone } = req.body ?? {};
    const d = readDetails(details);
    if (d.error) return bad(res, d.error);
    const n = readName(customerName);
    if (n.error) return bad(res, n.error);
    const p = readPhone(customerPhone);
    if (p.error) return bad(res, p.error);
    const order = await orderModel.create({
      details: d.value,
      ...(n.value && { customerName: n.value }),
      ...(p.value && { customerPhone: p.value }),
      createdBy: await actorOf(req),
    });
    res.status(201).json({ message: 'Order added.', order: order.toJSON() });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/{role}/orders/:id  { details?, customerName?, customerPhone?, status? }
// status "completed" = delivered / stocked; "pending" moves it back.
export const updateOrder = async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return bad(res, 'Invalid order id.', 'INVALID_ID');
    const { details, customerName, customerPhone, status } = req.body ?? {};
    if ([details, customerName, customerPhone, status].every((v) => v === undefined)) return bad(res, 'Nothing to update.');
    const $set = {};
    const $unset = {};
    if (details !== undefined) {
      const d = readDetails(details);
      if (d.error) return bad(res, d.error);
      $set.details = d.value;
    }
    if (customerName !== undefined) {
      const n = readName(customerName);
      if (n.error) return bad(res, n.error);
      if (n.value) $set.customerName = n.value;
      else $unset.customerName = 1;
    }
    if (customerPhone !== undefined) {
      const p = readPhone(customerPhone);
      if (p.error) return bad(res, p.error);
      if (p.value) $set.customerPhone = p.value;
      else $unset.customerPhone = 1;
    }
    if (status !== undefined) {
      if (status === 'completed') {
        $set.status = 'completed';
        $set.completedAt = new Date();
        $set.completedBy = await actorOf(req);
      } else if (status === 'pending') {
        $set.status = 'pending';
        $unset.completedAt = 1;
        $unset.completedBy = 1;
      } else return bad(res, 'Status must be "pending" or "completed".');
    }
    const order = await orderModel.findByIdAndUpdate(
      req.params.id,
      { ...(Object.keys($set).length && { $set }), ...(Object.keys($unset).length && { $unset }) },
      { returnDocument: 'after', runValidators: true }
    );
    if (!order) return notFound(res);
    const message =
      status === 'completed' ? 'Order completed.' : status === 'pending' ? 'Order moved back to pending.' : 'Order updated.';
    res.json({ message, order: order.toJSON() });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/{role}/orders/:id
export const deleteOrder = async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return bad(res, 'Invalid order id.', 'INVALID_ID');
    const order = await orderModel.findByIdAndDelete(req.params.id);
    if (!order) return notFound(res);
    res.json({ message: 'Order deleted.' });
  } catch (error) {
    next(error);
  }
};
