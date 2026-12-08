import mongoose from 'mongoose';

const employeeSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 30,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    phone: { type: String, required: [true, 'Phone number is required'], trim: true, maxlength: 16 }, // new values: 10-digit Indian mobile (validated on input)
    password: { type: String, required: [true, 'Password is required'], select: false },
    // The admin who created this employee (employees cannot sign themselves up).
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'admins', required: true },
    // false = the admin revoked this employee's access: login and refresh are refused.
    isActive: { type: Boolean, default: true },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

employeeSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.failedLoginAttempts;
    delete ret.lockUntil;
    delete ret.__v;
    return ret;
  },
});

const employeeModel = mongoose.model('employees', employeeSchema);

export default employeeModel;
