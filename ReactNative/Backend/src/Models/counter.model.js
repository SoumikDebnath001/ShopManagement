import mongoose from 'mongoose';

// Running numbers, e.g. the next bill number. One document per sequence name.
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true }, // sequence name, e.g. "bill"
  seq: { type: Number, default: 0 },
});

const counterModel = mongoose.model('counters', counterSchema);

// Atomically returns the next number in the sequence (1, 2, 3…).
export const nextNumber = async (name) => {
  const doc = await counterModel.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  return doc.seq;
};

export default counterModel;
