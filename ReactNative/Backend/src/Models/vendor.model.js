import mongoose from 'mongoose';

const actorSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['admin', 'employee'], required: true },
    user: { type: mongoose.Schema.Types.ObjectId, required: true },
    username: { type: String },
  },
  { _id: false }
);

// One change to what the shop owes the vendor: more due, or a payment.
const txSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['due', 'payment'], required: true },
    amount: { type: Number, required: true, min: 0.01 },
    note: { type: String, trim: true, maxlength: 200 },
    balanceAfter: { type: Number, required: true, min: 0 },
    by: { type: actorSchema, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// A supplier the shop buys from. `due` = what the shop still owes them.
const vendorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, match: /^[6-9][0-9]{9}$/ },
    due: { type: Number, default: 0, min: 0 },
    transactions: { type: [txSchema], default: [] },
  },
  { timestamps: true }
);

vendorSchema.index({ name: 1 });

vendorSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const vendorModel = mongoose.model('vendors', vendorSchema);
export default vendorModel;
