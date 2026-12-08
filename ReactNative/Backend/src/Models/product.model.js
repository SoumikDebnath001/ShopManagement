import mongoose from 'mongoose';

const round2 = (n) => Math.round(n * 100) / 100;

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'categories', required: true, index: true },
    subCategory: { type: mongoose.Schema.Types.ObjectId, ref: 'subcategories', required: true, index: true },
    // Optional unique code: a scanned barcode or a code typed by hand. Stored
    // upper-case; the unique index (below) stops the same code being saved twice.
    sku: { type: String, trim: true, uppercase: true, maxlength: 64 },
    // Selling price.
    price: { type: Number, required: true, min: 0 },
    // Max discount in percent (0-100) that may be given on `price` at billing.
    discount: { type: Number, default: 0, min: 0, max: 100 },
    // What the shop paid for the item. ADMIN ONLY: hidden unless a query asks for
    // it with .select('+costPrice'), so employee routes can never leak it.
    // Missing when an employee added the product: the admin fills it in later.
    costPrice: { type: Number, min: 0, select: false },
    stock: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId }, // admin or employee id
    createdByRole: { type: String, enum: ['admin', 'employee'] },
  },
  { timestamps: true, id: false }
);

productSchema.index({ sku: 1 }, { unique: true, partialFilterExpression: { sku: { $type: 'string' } } });
productSchema.index({ name: 1 }, { collation: { locale: 'en' } }); // employee list: A–Z
productSchema.index({ createdAt: -1 }); // admin list: newest first

// Lowest allowed price: selling price minus the max discount.
productSchema.virtual('finalPrice').get(function finalPrice() {
  return round2(this.price * (1 - (this.discount || 0) / 100));
});

productSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const productModel = mongoose.model('products', productSchema);
export default productModel;
