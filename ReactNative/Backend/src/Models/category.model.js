import mongoose from 'mongoose';

// Top level of the catalogue, e.g. "Grocery". Names are unique, ignoring case.
const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    // Lower-case copy of the name: the unique index on it blocks "Grocery" vs "grocery".
    nameKey: { type: String, required: true, unique: true, select: false },
  },
  { timestamps: true }
);

categorySchema.pre('validate', function setKey() {
  if (this.name) this.nameKey = this.name.trim().toLowerCase();
});

categorySchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.nameKey;
    delete ret.__v;
    return ret;
  },
});

const categoryModel = mongoose.model('categories', categorySchema);
export default categoryModel;
