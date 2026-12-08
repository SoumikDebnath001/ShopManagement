import mongoose from 'mongoose';
import noteModel from '../Models/note.model.js';

export const MAX_NOTE_WORDS = 500;
const MAX_NOTE_CHARS = 5000; // hard cap so 500 very long "words" can't bloat the DB
const MAX_NOTES_PER_EMPLOYEE = 1000;

const countWords = (text) => text.trim().split(/\s+/).filter(Boolean).length;

const checkText = (text) => {
  if (typeof text !== 'string' || !text.trim()) return 'Note cannot be empty.';
  if (countWords(text) > MAX_NOTE_WORDS) return `Note can be at most ${MAX_NOTE_WORDS} words.`;
  if (text.trim().length > MAX_NOTE_CHARS) return `Note can be at most ${MAX_NOTE_CHARS} characters.`;
  return null;
};

const badRequest = (res, message) => res.status(400).json({ code: 'VALIDATION_ERROR', message });

// Every lookup is scoped to the logged-in employee, so nobody can touch another person's notes.
const findOwnNote = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    res.status(400).json({ code: 'INVALID_ID', message: 'Invalid note id.' });
    return null;
  }
  const note = await noteModel.findOne({ _id: id, employee: req.auth.userId });
  if (!note) res.status(404).json({ code: 'NOT_FOUND', message: 'Note not found.' });
  return note;
};

// GET /api/employee/notes
export const listNotes = async (req, res, next) => {
  try {
    const notes = await noteModel
      .find({ employee: req.auth.userId })
      .sort({ pinned: -1, updatedAt: -1 })
      .limit(MAX_NOTES_PER_EMPLOYEE);
    res.json({ notes: notes.map((n) => n.toJSON()) });
  } catch (error) {
    next(error);
  }
};

// POST /api/employee/notes  Body: { text }
export const createNote = async (req, res, next) => {
  try {
    const error = checkText(req.body?.text);
    if (error) return badRequest(res, error);

    if ((await noteModel.countDocuments({ employee: req.auth.userId })) >= MAX_NOTES_PER_EMPLOYEE) {
      return badRequest(res, `You can keep at most ${MAX_NOTES_PER_EMPLOYEE} notes. Delete some first.`);
    }
    const note = await noteModel.create({ employee: req.auth.userId, text: req.body.text.trim() });
    res.status(201).json({ message: 'Note added.', note: note.toJSON() });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/employee/notes/:id  Body: any of { text, pinned }
export const updateNote = async (req, res, next) => {
  try {
    const { text, pinned } = req.body ?? {};
    if (text === undefined && pinned === undefined) return badRequest(res, 'Nothing to update.');
    if (text !== undefined) {
      const error = checkText(text);
      if (error) return badRequest(res, error);
    }
    if (pinned !== undefined && typeof pinned !== 'boolean') return badRequest(res, '`pinned` must be true or false.');

    const note = await findOwnNote(req, res);
    if (!note) return;
    if (text !== undefined) note.text = text.trim();
    if (pinned !== undefined) note.pinned = pinned;
    await note.save();
    res.json({ message: 'Note updated.', note: note.toJSON() });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/employee/notes/:id
export const deleteNote = async (req, res, next) => {
  try {
    const note = await findOwnNote(req, res);
    if (!note) return;
    await note.deleteOne();
    res.json({ message: 'Note deleted.', id: String(note._id) });
  } catch (error) {
    next(error);
  }
};
