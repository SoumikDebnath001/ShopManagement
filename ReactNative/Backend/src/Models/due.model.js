import mongoose from 'mongoose';

// Who did it: admin or employee, kept with a copy of the username for display.
const actorSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['admin', 'employee'], required: true },
    user: { type: mongoose.Schema.Types.ObjectId, required: true },
    username: { type: String },
  },
  { _id: false }
);

// One billed item, copied at billing time so later price changes don't rewrite history.
const itemSchema = new mongoose.Schema(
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

// A bill added to the due.
const entrySchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    items: { type: [itemSchema], default: [] },
    note: { type: String, maxlength: 200 },
    by: { type: actorSchema, required: true },
    billNumber: { type: Number }, // the bill generated for this entry
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Money received against the due.
const paymentSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0.01 },
    note: { type: String, maxlength: 200 },
    by: { type: actorSchema, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// A customer's running due. Each customer has at most ONE open due: new credit
// bills are added to it. Once fully paid it becomes "cleared" (history) and the
// next credit bill starts a new open due. Dues are never deleted.
const dueSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'customers', required: true },
    status: { type: String, enum: ['open', 'cleared'], default: 'open', index: true },
    total: { type: Number, default: 0, min: 0 }, // sum of entries
    paid: { type: Number, default: 0, min: 0 }, // sum of payments
    entries: { type: [entrySchema], default: [] },
    payments: { type: [paymentSchema], default: [] },
    clearedAt: { type: Date, default: null },
  },
  { timestamps: true, id: false }
);

// The database itself guarantees one open due per customer.
dueSchema.index({ customer: 1 }, { unique: true, partialFilterExpression: { status: 'open' }, name: 'one_open_due_per_customer' });
// A customer's full due history (open and cleared).
dueSchema.index({ customer: 1, createdAt: -1 });
// Dashboard: find dues with entries / payments in a date range without scanning all.
dueSchema.index({ 'entries.createdAt': 1 });
dueSchema.index({ 'payments.createdAt': 1 });

dueSchema.virtual('balance').get(function balance() {
  return Math.round((this.total - this.paid) * 100) / 100;
});

dueSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const dueModel = mongoose.model('dues', dueSchema);
export default dueModel;
