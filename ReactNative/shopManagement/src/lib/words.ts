export const MAX_NOTE_WORDS = 500;

export const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
