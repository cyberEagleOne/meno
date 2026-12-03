import { logger } from "../services/logger";
import { getSqlDriver } from "./sqlDriver";

export interface ChapterVerseProgress {
  read: number;
  total: number;
  lastVerse: number;
}

export async function loadChapterHighlights(
  bookId: string,
  chapter: number,
): Promise<number[]> {
  const sql = getSqlDriver();
  const rows = await sql.getAll<{ verse: number }>(
    "SELECT verse FROM verse_highlights WHERE book_id = ? AND chapter = ? ORDER BY verse ASC",
    bookId,
    chapter,
  );
  return rows.map((row) => row.verse);
}

export async function setVerseHighlight(
  bookId: string,
  chapter: number,
  verse: number,
  highlighted: boolean,
): Promise<void> {
  const sql = getSqlDriver();
  if (highlighted) {
    await sql.run(
      `INSERT INTO verse_highlights (book_id, chapter, verse, highlighted_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(book_id, chapter, verse) DO UPDATE SET
         highlighted_at = excluded.highlighted_at`,
      bookId,
      chapter,
      verse,
      new Date().toISOString(),
    );
    logger.debug("DATABASE", "verse_highlight_saved", { bookId, chapter, verse });
    return;
  }

  await sql.run(
    "DELETE FROM verse_highlights WHERE book_id = ? AND chapter = ? AND verse = ?",
    bookId,
    chapter,
    verse,
  );
  logger.debug("DATABASE", "verse_highlight_removed", { bookId, chapter, verse });
}

export async function saveChapterVerseTotal(
  bookId: string,
  chapter: number,
  totalVerses: number,
): Promise<void> {
  if (totalVerses <= 0) return;
  const sql = getSqlDriver();
  await sql.run(
    `INSERT INTO chapter_verse_totals (book_id, chapter, total_verses)
     VALUES (?, ?, ?)
     ON CONFLICT(book_id, chapter) DO UPDATE SET
       total_verses = excluded.total_verses`,
    bookId,
    chapter,
    totalVerses,
  );
}

export async function loadBookVerseProgress(
  bookId: string,
): Promise<Record<number, ChapterVerseProgress>> {
  const sql = getSqlDriver();
  const [highlightRows, totalRows] = await Promise.all([
    sql.getAll<{ chapter: number; read_count: number; max_verse: number }>(
      `SELECT chapter, COUNT(*) AS read_count, MAX(verse) AS max_verse
       FROM verse_highlights
       WHERE book_id = ?
       GROUP BY chapter`,
      bookId,
    ),
    sql.getAll<{ chapter: number; total_verses: number }>(
      "SELECT chapter, total_verses FROM chapter_verse_totals WHERE book_id = ?",
      bookId,
    ),
  ]);

  const totalsByChapter = new Map<number, number>();
  for (const row of totalRows) {
    totalsByChapter.set(row.chapter, row.total_verses);
  }

  const result: Record<number, ChapterVerseProgress> = {};
  for (const row of highlightRows) {
    if (row.read_count > 0) {
      result[row.chapter] = {
        read: row.read_count,
        total: totalsByChapter.get(row.chapter) ?? 0,
        lastVerse: row.max_verse,
      };
    }
  }
  return result;
}

export async function loadChapterVerseProgress(
  bookId: string,
  chapter: number,
): Promise<ChapterVerseProgress | null> {
  const sql = getSqlDriver();
  const [highlightRow, totalRow] = await Promise.all([
    sql.getFirst<{ read_count: number; max_verse: number }>(
      `SELECT COUNT(*) AS read_count, MAX(verse) AS max_verse
       FROM verse_highlights
       WHERE book_id = ? AND chapter = ?`,
      bookId,
      chapter,
    ),
    sql.getFirst<{ total_verses: number }>(
      "SELECT total_verses FROM chapter_verse_totals WHERE book_id = ? AND chapter = ?",
      bookId,
      chapter,
    ),
  ]);

  if (!highlightRow || highlightRow.read_count <= 0) return null;
  return {
    read: highlightRow.read_count,
    total: totalRow?.total_verses ?? 0,
    lastVerse: highlightRow.max_verse,
  };
}

export async function loadChapterFavorites(
  bookId: string,
  chapter: number,
): Promise<number[]> {
  const sql = getSqlDriver();
  const rows = await sql.getAll<{ verse: number }>(
    "SELECT verse FROM verse_favorites WHERE book_id = ? AND chapter = ? ORDER BY verse ASC",
    bookId,
    chapter,
  );
  return rows.map((row) => row.verse);
}

export async function setVerseFavorite(
  bookId: string,
  chapter: number,
  verse: number,
  favorited: boolean,
): Promise<void> {
  const sql = getSqlDriver();
  if (favorited) {
    await sql.run(
      `INSERT INTO verse_favorites (book_id, chapter, verse, favorited_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(book_id, chapter, verse) DO UPDATE SET
         favorited_at = excluded.favorited_at`,
      bookId,
      chapter,
      verse,
      new Date().toISOString(),
    );
    logger.debug("DATABASE", "verse_favorite_saved", { bookId, chapter, verse });
    return;
  }

  await sql.run(
    "DELETE FROM verse_favorites WHERE book_id = ? AND chapter = ? AND verse = ?",
    bookId,
    chapter,
    verse,
  );
  logger.debug("DATABASE", "verse_favorite_removed", { bookId, chapter, verse });
}
