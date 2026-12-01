import { DatabaseSync } from "node:sqlite";

import { initProgressDb } from "../db";
import { setSqlDriver, type SqlDriver, type SqlParam } from "../sqlDriver";
import {
  loadBookVerseProgress,
  loadChapterHighlights,
  loadChapterVerseProgress,
  saveChapterVerseTotal,
  setVerseHighlight,
} from "../verseHighlightRepository";

function openInMemorySqliteDriver(): SqlDriver & { close: () => void } {
  const db = new DatabaseSync(":memory:");
  const bind = (params: SqlParam[]) => params as (string | number | null | Uint8Array)[];
  const run = async (sql: string, ...params: SqlParam[]) => {
    db.prepare(sql).run(...bind(params));
  };
  return {
    exec: async (sql) => {
      db.exec(sql);
    },
    getFirst: async <T,>(sql: string, ...params: SqlParam[]) =>
      (db.prepare(sql).get(...bind(params)) as T | undefined) ?? null,
    getAll: async <T,>(sql: string, ...params: SqlParam[]) =>
      db.prepare(sql).all(...bind(params)) as T[],
    run,
    transaction: async (task) => {
      db.exec("BEGIN IMMEDIATE");
      try {
        await task({ run });
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    close: () => db.close(),
  };
}

describe("verseHighlightRepository", () => {
  let driver: ReturnType<typeof openInMemorySqliteDriver>;

  beforeEach(async () => {
    driver = openInMemorySqliteDriver();
    setSqlDriver(driver);
    await initProgressDb();
  });

  afterEach(() => {
    driver.close();
  });

  it("saves, lists in verse order, and removes verse highlights per chapter", async () => {
    await setVerseHighlight("kejadian", 1, 5, true);
    await setVerseHighlight("kejadian", 1, 2, true);
    await setVerseHighlight("kejadian", 1, 5, true);
    await setVerseHighlight("kejadian", 2, 1, true);

    expect(await loadChapterHighlights("kejadian", 1)).toEqual([2, 5]);
    expect(await loadChapterHighlights("kejadian", 2)).toEqual([1]);

    await setVerseHighlight("kejadian", 1, 2, false);
    expect(await loadChapterHighlights("kejadian", 1)).toEqual([5]);
  });

  it("tracks per-chapter read/total verse progress across a book", async () => {
    await saveChapterVerseTotal("kejadian", 1, 20);
    await setVerseHighlight("kejadian", 1, 1, true);
    await setVerseHighlight("kejadian", 1, 10, true);

    expect(await loadChapterVerseProgress("kejadian", 1)).toEqual({
      read: 2,
      total: 20,
      lastVerse: 10,
    });
    expect(await loadChapterVerseProgress("kejadian", 2)).toBeNull();
    expect(await loadBookVerseProgress("kejadian")).toEqual({
      1: { read: 2, total: 20, lastVerse: 10 },
    });
  });
});
