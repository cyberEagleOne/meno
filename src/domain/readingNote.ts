export interface ReadingNote {
  id: string;
  bookId: string;
  chapter: number;
  verseRef: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReadingNoteInput {
  bookId: string;
  chapter: number;
  verseRef?: string;
  title: string;
  content: string;
}

export interface ReadingNoteValidationErrors {
  bookId?: string;
  chapter?: string;
  title?: string;
  content?: string;
}

export type ReadingNoteValidationResult =
  | { valid: true; value: Required<ReadingNoteInput> }
  | { valid: false; errors: ReadingNoteValidationErrors };

export const NOTE_TITLE_MIN = 3;
export const NOTE_TITLE_MAX = 80;
export const NOTE_CONTENT_MIN = 5;
export const NOTE_CONTENT_MAX = 1000;

/**
 * Validates user input for creating or updating a ReadingNote.
 * Pure domain function with no UI or storage side effects.
 */
export function validateReadingNoteInput(input: ReadingNoteInput): ReadingNoteValidationResult {
  const errors: ReadingNoteValidationErrors = {};
  const bookId = input.bookId.trim();
  const verseRef = (input.verseRef ?? "").trim();
  const title = input.title.trim();
  const content = input.content.trim();

  if (!bookId) {
    errors.bookId = "Pilih kitab terlebih dahulu.";
  }

  if (!Number.isInteger(input.chapter) || input.chapter < 1 || input.chapter > 150) {
    errors.chapter = "Pasal harus berupa angka 1–150.";
  }

  if (title.length < NOTE_TITLE_MIN) {
    errors.title = `Judul minimal ${NOTE_TITLE_MIN} karakter.`;
  } else if (title.length > NOTE_TITLE_MAX) {
    errors.title = `Judul maksimal ${NOTE_TITLE_MAX} karakter.`;
  }

  if (content.length < NOTE_CONTENT_MIN) {
    errors.content = `Isi catatan minimal ${NOTE_CONTENT_MIN} karakter.`;
  } else if (content.length > NOTE_CONTENT_MAX) {
    errors.content = `Isi catatan maksimal ${NOTE_CONTENT_MAX} karakter.`;
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    value: {
      bookId,
      chapter: input.chapter,
      verseRef,
      title,
      content,
    },
  };
}

/**
 * Validates and normalizes a raw JSON object returned by the Supabase REST API.
 * Throws if any required field is missing or has an invalid type/value.
 */
export function parseReadingNoteFromApi(raw: unknown): ReadingNote {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Format model catatan dari API tidak valid.");
  }

  const record = raw as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id.trim() : "";
  const bookId = typeof record.book_id === "string" ? record.book_id.trim() : "";
  const chapter = typeof record.chapter === "number" ? record.chapter : Number.NaN;
  const verseRef = typeof record.verse_ref === "string" ? record.verse_ref.trim() : "";
  const title = typeof record.title === "string" ? record.title.trim() : "";
  const content = typeof record.content === "string" ? record.content.trim() : "";
  const createdAt = typeof record.created_at === "string" ? record.created_at.trim() : "";
  const updatedAt = typeof record.updated_at === "string" ? record.updated_at.trim() : "";

  if (!id || !bookId || !Number.isInteger(chapter) || chapter < 1 || !title || !content || !createdAt || !updatedAt) {
    throw new Error("Data catatan dari API tidak lengkap atau tidak valid.");
  }

  return {
    id,
    bookId,
    chapter,
    verseRef,
    title,
    content,
    createdAt,
    updatedAt,
  };
}
