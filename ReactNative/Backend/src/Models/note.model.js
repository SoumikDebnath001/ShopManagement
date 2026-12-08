import mongoose from 'mongoose';

// A personal note written by an employee. Only its author can see or change it.
const noteSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'employees', required: true },
    text: { type: String, required: true, trim: true, maxlength: 5000 },
    pinned: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Listing query: one employee's notes, pinned first, newest first.
noteSchema.index({ employee: 1, pinned: -1, updatedAt: -1 });

noteSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const noteModel = mongoose.model('notes', noteSchema);

export default noteModel;
