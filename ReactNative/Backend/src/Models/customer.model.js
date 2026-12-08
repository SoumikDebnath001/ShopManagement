import mongoose from 'mongoose';

// A shop customer. The phone number (optional) identifies a returning customer:
// typing it at billing brings their details back automatically.
const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, trim: true, match: /^[6-9][0-9]{9}$/ }, // Indian mobile, 10 digits
  },
  { timestamps: true }
);

// Unique when present; customers without a phone are allowed any number of times.
customerSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } });

customerSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const customerModel = mongoose.model('customers', customerSchema);
export default customerModel;
