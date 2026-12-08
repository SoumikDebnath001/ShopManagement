import mongoose from 'mongoose';

// Only ONE admin may ever exist. `singleton` always holds the same value and has a
// unique index, so the database itself rejects a second admin, even if two setup
// requests race each other.
const adminSchema = new mongoose.Schema(
  {
    singleton: { type: String, default: 'admin', enum: ['admin'], unique: true, select: false },
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 30,
    },
    password: { type: String, required: [true, 'Password is required'], select: false },
    // Brute-force protection: counts wrong passwords and locks the account for a while.
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

adminSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.singleton;
    delete ret.password;
    delete ret.failedLoginAttempts;
    delete ret.lockUntil;
    delete ret.__v;
    return ret;
  },
});

const adminModel = mongoose.model('admins', adminSchema);

export default adminModel;
