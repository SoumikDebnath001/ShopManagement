import mongoose from 'mongoose';
import config from '../config/config.js';
import billModel from '../Models/bill.model.js';
import categoryModel from '../Models/category.model.js';
import dueModel from '../Models/due.model.js';
import orderModel from '../Models/order.model.js';
import productModel from '../Models/product.model.js';
import subCategoryModel from '../Models/subCategory.model.js';

const PERIODS = ['day', 'month', 'year'];
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const money = (n) => Math.round(n * 100) / 100;

// Start/end (UTC instants) of the day, month or year containing `date`, measured
// on the shop's clock (India by default), so "today" means the shop's today.
export const periodRange = (period, date) => {
  const offsetMs = config.SHOP_UTC_OFFSET_MINUTES * 60 * 1000;
  const [, y, m, d] = DATE.exec(date).map(Number);
  let start, end;
  if (period === 'day') {
    start = Date.UTC(y, m - 1, d);
    end = Date.UTC(y, m - 1, d + 1);
  } else if (period === 'month') {
    start = Date.UTC(y, m - 1, 1);
    end = Date.UTC(y, m, 1);
  } else {
    start = Date.UTC(y, 0, 1);
    end = Date.UTC(y + 1, 0, 1);
  }
  return { start: new Date(start - offsetMs), end: new Date(end - offsetMs) };
};

// Today's date on the shop's clock, as YYYY-MM-DD.
const shopToday = () =>
  new Date(Date.now() + config.SHOP_UTC_OFFSET_MINUTES * 60 * 1000).toISOString().slice(0, 10);

// GET /api/admin/dashboard?period=day|month|year&date=YYYY-MM-DD
export const getDashboard = async (req, res, next) => {
  try {
    const period = PERIODS.includes(req.query.period) ? req.query.period : 'day';
    const date = typeof req.query.date === 'string' && DATE.test(req.query.date) ? req.query.date : shopToday();
    const { start, end } = periodRange(period, date);
    if (Number.isNaN(start.getTime())) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Invalid date.' });
    }

    const lowStock = mongoose.trusted({ $lte: config.LOW_STOCK });

    const [products, categories, subCategories, restockCount, restockItems, billed, collected, outstanding, paid, ordersInPeriod, ordersPending] =
      await Promise.all([
        productModel.countDocuments(),
        categoryModel.countDocuments(),
        subCategoryModel.countDocuments(),
        productModel.countDocuments({ stock: lowStock }),
        productModel.find({ stock: lowStock }).select('name stock').sort({ stock: 1, name: 1 }).limit(20).lean(),
        // Bills recorded in the period (every bill put on due).
        dueModel.aggregate([
          { $match: { 'entries.createdAt': { $gte: start, $lt: end } } }, // index: only dues touched in range
          { $unwind: '$entries' },
          { $match: { 'entries.createdAt': { $gte: start, $lt: end } } },
          { $group: { _id: null, amount: { $sum: '$entries.amount' }, bills: { $sum: 1 } } },
        ]),
        // Due payments received in the period.
        dueModel.aggregate([
          { $match: { 'payments.createdAt': { $gte: start, $lt: end } } },
          { $unwind: '$payments' },
          { $match: { 'payments.createdAt': { $gte: start, $lt: end } } },
          { $group: { _id: null, amount: { $sum: '$payments.amount' } } },
        ]),
        // Everything still owed right now.
        dueModel.aggregate([
          { $match: { status: 'open' } },
          { $group: { _id: null, amount: { $sum: { $subtract: ['$total', '$paid'] } } } },
        ]),
        // Every sale in the period has a bill (paid or on due).
        billModel.aggregate([
          { $match: { createdAt: { $gte: start, $lt: end } } },
          { $group: { _id: '$status', amount: { $sum: '$total' }, bills: { $sum: 1 } } },
        ]),
        // Orders taken in the period, and how many are still pending now.
        orderModel.countDocuments({ createdAt: mongoose.trusted({ $gte: start, $lt: end }) }),
        orderModel.countDocuments({ status: 'pending' }),
      ]);

    const billedAmount = money(billed[0]?.amount ?? 0); // due given in the period
    const salesAmount = money(paid.reduce((s, g) => s + g.amount, 0));
    const salesBills = paid.reduce((s, g) => s + g.bills, 0);
    const stillOnDue = money(paid.find((g) => g._id === 'due')?.amount ?? 0);
    res.json({
      period,
      date,
      range: { start, end },
      products,
      categories,
      subCategories,
      // All sales in the period (every bill, paid or on due).
      sales: { amount: salesAmount, bills: salesBills, paid: money(salesAmount - stillOnDue), onDue: stillOnDue },
      dues: {
        given: billedAmount,
        collected: money(collected[0]?.amount ?? 0),
        outstanding: money(outstanding[0]?.amount ?? 0),
      },
      orders: { total: ordersInPeriod, pending: ordersPending },
      restock: { threshold: config.LOW_STOCK, count: restockCount, items: restockItems },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/employee/dashboard
// Today only, no filter. Sale / bills / due count what THIS employee did today
// (employees only see their own bills); restock and pending orders are shop-wide.
export const getEmployeeDashboard = async (req, res, next) => {
  try {
    const { start, end } = periodRange('day', shopToday());
    const me = new mongoose.Types.ObjectId(req.auth.userId);
    const [bills, dues, restock, pendingOrders] = await Promise.all([
      billModel.aggregate([
        { $match: { 'createdBy.user': me, createdAt: { $gte: start, $lt: end } } },
        { $group: { _id: null, amount: { $sum: '$total' }, count: { $sum: 1 } } },
      ]),
      dueModel.aggregate([
        { $match: { 'entries.createdAt': { $gte: start, $lt: end } } },
        { $unwind: '$entries' },
        { $match: { 'entries.by.user': me, 'entries.createdAt': { $gte: start, $lt: end } } },
        { $group: { _id: null, amount: { $sum: '$entries.amount' }, count: { $sum: 1 } } },
      ]),
      productModel.countDocuments({ stock: mongoose.trusted({ $lte: config.LOW_STOCK }) }),
      orderModel.countDocuments({ status: 'pending' }),
    ]);
    res.json({
      date: shopToday(),
      sales: { amount: money(bills[0]?.amount ?? 0) },
      bills: { count: bills[0]?.count ?? 0 },
      dues: { amount: money(dues[0]?.amount ?? 0), count: dues[0]?.count ?? 0 },
      restock: { count: restock, threshold: config.LOW_STOCK },
      orders: { pending: pendingOrders },
    });
  } catch (error) {
    next(error);
  }
};
