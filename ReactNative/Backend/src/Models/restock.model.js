import mongoose from 'mongoose';

// One stock delivery: how many of a product were added, and by whom.
const restockSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'products', required: true },
    name: { type: String, required: true }, // product name at the time
    qty: { type: Number, required: true, min: 1 },
    stockAfter: { type: Number, required: true, min: 0 },
    note: { type: String, trim: true, maxlength: 200 },
    by: {
      role: { type: String, enum: ['admin', 'employee'], required: true },
      user: { type: mongoose.Schema.Types.ObjectId, required: true },
      username: { type: String },
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

restockSchema.index({ createdAt: -1 });

restockSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const restockModel = mongoose.model('restocks', restockSchema);
export default restockModel;
