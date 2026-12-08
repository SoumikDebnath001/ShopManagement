import mongoose from 'mongoose';

const actorSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['admin', 'employee'], required: true },
    user: { type: mongoose.Schema.Types.ObjectId, required: true },
    username: { type: String },
  },
  { _id: false }
);

// One billed product, copied at billing time so later product edits don't change old bills.
const lineSchema = new mongoose.Schema(
  {
    // For a custom item this is just a line id; it is not a product.
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'products', required: true },
    custom: { type: Boolean }, // typed at the counter, not from the product list (no stock)
    name: { type: String, required: true },
    sku: { type: String },
    price: { type: Number, required: true, min: 0 },
    qty: { type: Number, required: true, min: 1 },
    discount: { type: Number, default: 0, min: 0 }, // ₹ off this line
    sellingPrice: { type: Number, min: 0 }, // price per unit agreed at the counter, if one was set
    total: { type: Number, required: true, min: 0 }, // price × qty − discount
    maxDiscountPct: { type: Number, default: 0, min: 0, max: 100 },
  },
  { _id: false }
);

// A sale. "paid" = paid in full at the counter. "due" = put on a customer's due:
// it carries the due id until that due is fully paid, then becomes "paid" and
// the due id is removed.
const billSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true, unique: true }, // bill no. 1, 2, 3…
    customerName: { type: String, trim: true, maxlength: 80 }, // empty = walk-in "Customer"
    items: { type: [lineSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 }, // sum of line discounts
    total: { type: Number, required: true, min: 0 }, // subtotal − discount
    status: { type: String, enum: ['paid', 'due'], default: 'paid', index: true },
    due: { type: mongoose.Schema.Types.ObjectId, ref: 'dues', index: true },
    createdBy: { type: actorSchema, required: true },
    // Admin edits, newest last.
    edits: {
      type: [new mongoose.Schema({ by: actorSchema, at: { type: Date, default: Date.now } }, { _id: false })],
      default: [],
    },
  },
  { timestamps: true }
);

billSchema.index({ createdAt: -1 });
billSchema.index({ 'createdBy.user': 1, createdAt: -1 });

billSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const billModel = mongoose.model('bills', billSchema);
export default billModel;
