import mongoose from 'mongoose';

const actorSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['admin', 'employee'], required: true },
    user: { type: mongoose.Schema.Types.ObjectId, required: true },
    username: { type: String },
  },
  { _id: false }
);

// A customer's order written as plain text ("2 kg rice, 1 Parle-G box…").
// "pending" until it is delivered or the items are stocked, then "completed".
const orderSchema = new mongoose.Schema(
  {
    details: { type: String, required: true, trim: true, maxlength: 2000 },
    customerName: { type: String, trim: true, maxlength: 80 },
    customerPhone: { type: String, match: /^[6-9][0-9]{9}$/ },
    status: { type: String, enum: ['pending', 'completed'], default: 'pending' },
    completedAt: { type: Date },
    completedBy: { type: actorSchema },
    createdBy: { type: actorSchema, required: true },
  },
  { timestamps: true }
);

orderSchema.index({ status: 1, createdAt: -1 });

orderSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const orderModel = mongoose.model('orders', orderSchema);
export default orderModel;
