import mongoose from 'mongoose';

// Second level, always inside one category, e.g. Grocery → "Rice".
// The same name may exist under different categories, but not twice in one.
const subCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    nameKey: { type: String, required: true, select: false },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'categories', required: true, index: true },
  },
  { timestamps: true }
);

subCategorySchema.index({ category: 1, nameKey: 1 }, { unique: true });

subCategorySchema.pre('validate', function setKey() {
  if (this.name) this.nameKey = this.name.trim().toLowerCase();
});

subCategorySchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.nameKey;
    delete ret.__v;
    return ret;
  },
});

const subCategoryModel = mongoose.model('subcategories', subCategorySchema);
export default subCategoryModel;
