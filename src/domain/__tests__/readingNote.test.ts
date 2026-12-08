import {
  parseReadingNoteFromApi,
  validateReadingNoteInput,
} from "../readingNote";

describe("readingNote domain model and validation", () => {
  it("accepts a valid ReadingNoteInput and trims whitespace", () => {
    const result = validateReadingNoteInput({
      bookId: "  Yohanes ",
      chapter: 3,
      verseRef: " 16 ",
      title: "  Kasih Allah  ",
      content: "  Karena begitu besar kasih Allah akan dunia ini.  ",
    });

    expect(result).toEqual({
      valid: true,
      value: {
        bookId: "Yohanes",
        chapter: 3,
        verseRef: "16",
        title: "Kasih Allah",
        content: "Karena begitu besar kasih Allah akan dunia ini.",
      },
    });
  });

  it("rejects invalid ReadingNoteInput with field-level errors", () => {
    const result = validateReadingNoteInput({
      bookId: "",
      chapter: 0,
      title: "Hi",
      content: "Ok",
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors.bookId).toBeDefined();
      expect(result.errors.chapter).toBeDefined();
      expect(result.errors.title).toBeDefined();
      expect(result.errors.content).toBeDefined();
    }
  });

  it("parses a valid API payload into a ReadingNote model", () => {
    const note = parseReadingNoteFromApi({
      id: "note_1",
      book_id: "Mazmur",
      chapter: 23,
      verse_ref: "1",
      title: "Tuhan Gembalaku",
      content: "Takkan kekurangan aku.",
      created_at: "2026-12-08T07:00:00.000Z",
      updated_at: "2026-12-08T07:00:00.000Z",
    });

    expect(note).toEqual({
      id: "note_1",
      bookId: "Mazmur",
      chapter: 23,
      verseRef: "1",
      title: "Tuhan Gembalaku",
      content: "Takkan kekurangan aku.",
      createdAt: "2026-12-08T07:00:00.000Z",
      updatedAt: "2026-12-08T07:00:00.000Z",
    });
  });

  it("rejects an invalid API payload missing required fields", () => {
    expect(() =>
      parseReadingNoteFromApi({
        id: "note_1",
        book_id: "Mazmur",
        chapter: -5,
        title: "",
      }),
    ).toThrow("tidak lengkap");
  });
});
