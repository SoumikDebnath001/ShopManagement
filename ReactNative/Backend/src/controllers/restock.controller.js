import config from '../config/config.js';
import mongoose from 'mongoose';
import productModel from '../Models/product.model.js';
import restockModel from '../Models/restock.model.js';
import { actorOf } from '../utils/billing.js';
import { isId } from '../utils/catalogValidate.js';

const bad = (res, message, code = 'VALIDATION_ERROR') => res.status(400).json({ code, message });

// GET /api/{admin|employee}/restock
// Products that need restocking (stock at or below LOW_STOCK, emptiest first)
// and the latest restocks.
export const getRestock = async (req, res, next) => {
  try {
    const [needed, recent] = await Promise.all([
      productModel
        .find({ stock: mongoose.trusted({ $lte: config.LOW_STOCK }) })
        .select('name sku stock')
        .sort({ stock: 1, name: 1 })
        .limit(200)
        .lean(),
      restockModel.find().sort({ createdAt: -1 }).limit(30),
    ]);
    res.json({ threshold: config.LOW_STOCK, needed, recent: recent.map((r) => r.toJSON()) });
  } catch (error) {
    next(error);
  }
};

// POST /api/{admin|employee}/products/:id/restock   Body: { qty, note? }
// Adds stock that arrived. Stock is only ever increased here.
export const restockProduct = async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return bad(res, 'Invalid product id.', 'INVALID_ID');
    const { qty, note } = req.body ?? {};
    if (!Number.isInteger(qty) || qty < 1 || qty > 100000) return bad(res, 'Enter how many arrived (a whole number, 1 or more).');
    if (note !== undefined && note !== null && (typeof note !== 'string' || note.trim().length > 200)) {
      return bad(res, 'Note must be text up to 200 characters.');
    }
    const product = await productModel.findOneAndUpdate(
      { _id: req.params.id },
      { $inc: { stock: qty } },
      { returnDocument: 'after' }
    );
    if (!product) return res.status(404).json({ code: 'NOT_FOUND', message: 'Product not found.' });
    const entry = await restockModel.create({
      product: product._id,
      name: product.name,
      qty,
      stockAfter: product.stock,
      note: note?.trim() || undefined,
      by: await actorOf(req),
    });
    res.status(201).json({
      message: `Added ${qty} to “${product.name}”. Stock is now ${product.stock}.`,
      product: { _id: product._id, name: product.name, stock: product.stock },
      restock: entry.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};
