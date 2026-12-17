import {
  parseReadingNoteFromApi,
  validateReadingNoteInput,
  type ReadingNote,
  type ReadingNoteInput,
} from "../domain/readingNote";
import { ApiHttpError, requestJson, type FetchLike } from "../services/apiClient";
import { logger } from "../services/logger";
import {
  buildSupabaseHeaders,
  getSupabaseConfig,
  type SupabaseConfig,
} from "../services/supabaseConfig";
import { getValidAccessToken, refreshAuthSession } from "./accountRepository";
import { getSqlDriver } from "./sqlDriver";

export interface ReadingNoteApiOptions {
  config?: SupabaseConfig | null;
  fetchImpl?: FetchLike;
  accessToken?: string;
}

export interface LoadNotesResult {
  notes: ReadingNote[];
  source: "online_api" | "local_cache";
  error?: Error;
}

interface CachedNoteRow {
  id: string;
  book_id: string;
  chapter: number;
  verse_ref: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

function generateNoteId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `note_${Date.now()}_${rand}`;
}

function resolveConfig(options?: ReadingNoteApiOptions): SupabaseConfig {
  const cfg = options?.config !== undefined ? options.config : getSupabaseConfig();
  if (!cfg) {
    throw new Error(
      "Konfigurasi Supabase (.env) belum diisi. Isi EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
  return cfg;
}

async function resolveAccessToken(
  cfg: SupabaseConfig,
  options?: ReadingNoteApiOptions,
): Promise<string> {
  if (options?.accessToken !== undefined) {
    const trimmed = options.accessToken.trim();
    if (!trimmed) {
      throw new Error("Token autentikasi tidak tersedia. Silakan masuk kembali.");
    }
    return trimmed;
  }
  return getValidAccessToken({ config: cfg, fetchImpl: options?.fetchImpl });
}

async function requestAuthenticatedJson<T>(
  cfg: SupabaseConfig,
  options: ReadingNoteApiOptions | undefined,
  runRequest: (accessToken: string) => Promise<T>,
): Promise<T> {
  const token = await resolveAccessToken(cfg, options);
  try {
    return await runRequest(token);
  } catch (err: unknown) {
    if (
      err instanceof ApiHttpError &&
      err.status === 401 &&
      options?.accessToken === undefined
    ) {
      const refreshed = await refreshAuthSession({
        config: cfg,
        fetchImpl: options?.fetchImpl,
      });
      return runRequest(refreshed.accessToken);
    }
    throw err;
  }
}

function toCachedRow(row: CachedNoteRow): ReadingNote {
  return {
    id: row.id,
    bookId: row.book_id,
    chapter: row.chapter,
    verseRef: row.verse_ref,
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Reads cached notes from local SQLite (meno.db). */
export async function loadCachedReadingNotes(): Promise<ReadingNote[]> {
  const sql = getSqlDriver();
  const rows = await sql.getAll<CachedNoteRow>(
    "SELECT id, book_id, chapter, verse_ref, title, content, created_at, updated_at FROM reading_notes_cache ORDER BY updated_at DESC",
  );
  return rows.map(toCachedRow);
}

async function replaceCachedReadingNotes(notes: ReadingNote[]): Promise<void> {
  const sql = getSqlDriver();
  await sql.transaction(async (tx) => {
    await tx.run("DELETE FROM reading_notes_cache");
    for (const note of notes) {
      await tx.run(
        `INSERT INTO reading_notes_cache (id, book_id, chapter, verse_ref, title, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        note.id,
        note.bookId,
        note.chapter,
        note.verseRef,
        note.title,
        note.content,
        note.createdAt,
        note.updatedAt,
      );
    }
  });
}

async function upsertCachedReadingNote(note: ReadingNote): Promise<void> {
  const sql = getSqlDriver();
  await sql.run(
    `INSERT INTO reading_notes_cache (id, book_id, chapter, verse_ref, title, content, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       book_id = excluded.book_id,
       chapter = excluded.chapter,
       verse_ref = excluded.verse_ref,
       title = excluded.title,
       content = excluded.content,
       updated_at = excluded.updated_at`,
    note.id,
    note.bookId,
    note.chapter,
    note.verseRef,
    note.title,
    note.content,
    note.createdAt,
    note.updatedAt,
  );
}

async function deleteCachedReadingNote(id: string): Promise<void> {
  const sql = getSqlDriver();
  await sql.run("DELETE FROM reading_notes_cache WHERE id = ?", id);
}

/**
 * GET /rest/v1/reading_notes — Fetches all reading notes from Supabase.
 * Returns [] when the server responds with an empty array or empty body.
 */
export async function fetchReadingNotes(options?: ReadingNoteApiOptions): Promise<ReadingNote[]> {
  const cfg = resolveConfig(options);
  const endpoint = `${cfg.url}/rest/v1/reading_notes?select=*&order=updated_at.desc`;
  const data = await requestAuthenticatedJson<unknown>(cfg, options, (accessToken) =>
    requestJson<unknown>(endpoint, {
      method: "GET",
      headers: buildSupabaseHeaders(cfg.anonKey, undefined, accessToken),
      fetchImpl: options?.fetchImpl,
    }),
  );

  if (data === null) {
    return [];
  }

  if (!Array.isArray(data)) {
    throw new Error("Respons daftar catatan dari API harus berupa array.");
  }

  return data.map((item) => parseReadingNoteFromApi(item));
}

/**
 * Loads reading notes online-first, syncing to SQLite cache on success and
 * falling back to local SQLite cache when offline or when the API fails.
 */
export async function loadReadingNotesWithFallback(
  options?: ReadingNoteApiOptions,
): Promise<LoadNotesResult> {
  try {
    const notes = await fetchReadingNotes(options);
    await replaceCachedReadingNotes(notes).catch((err) => {
      logger.warn("DATABASE", "reading_notes_cache_sync_failed", {
        message: err instanceof Error ? err.message : String(err),
      });
    });
    return { notes, source: "online_api" };
  } catch (err: unknown) {
    const error = err instanceof Error ? err : new Error(String(err));
    try {
      const cached = await loadCachedReadingNotes();
      return { notes: cached, source: "local_cache", error };
    } catch {
      throw error;
    }
  }
}

/**
 * POST /rest/v1/reading_notes — Creates a new reading note on Supabase and
 * stores it in the local SQLite cache.
 */
export async function createReadingNote(
  input: ReadingNoteInput,
  options?: ReadingNoteApiOptions,
): Promise<ReadingNote> {
  const validation = validateReadingNoteInput(input);
  if (!validation.valid) {
    const firstMsg = Object.values(validation.errors)[0] ?? "Input catatan tidak valid.";
    throw new Error(firstMsg);
  }

  const cfg = resolveConfig(options);
  const now = new Date().toISOString();
  const payload = {
    id: generateNoteId(),
    book_id: validation.value.bookId,
    chapter: validation.value.chapter,
    verse_ref: validation.value.verseRef,
    title: validation.value.title,
    content: validation.value.content,
    created_at: now,
    updated_at: now,
  };

  const endpoint = `${cfg.url}/rest/v1/reading_notes`;
  const data = await requestAuthenticatedJson<unknown>(cfg, options, (accessToken) =>
    requestJson<unknown>(endpoint, {
      method: "POST",
      headers: buildSupabaseHeaders(cfg.anonKey, { Prefer: "return=representation" }, accessToken),
      body: JSON.stringify(payload),
      fetchImpl: options?.fetchImpl,
    }),
  );

  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("Server tidak mengembalikan catatan yang baru dibuat.");
  }

  const created = parseReadingNoteFromApi(data[0]);
  await upsertCachedReadingNote(created).catch(() => {});
  return created;
}

/**
 * PATCH /rest/v1/reading_notes?id=eq.{id} — Updates an existing reading note
 * on Supabase and updates the local SQLite cache.
 */
export async function updateReadingNote(
  id: string,
  input: ReadingNoteInput,
  options?: ReadingNoteApiOptions,
): Promise<ReadingNote> {
  if (!id.trim()) {
    throw new Error("ID catatan tidak valid.");
  }

  const validation = validateReadingNoteInput(input);
  if (!validation.valid) {
    const firstMsg = Object.values(validation.errors)[0] ?? "Input catatan tidak valid.";
    throw new Error(firstMsg);
  }

  const cfg = resolveConfig(options);
  const payload = {
    book_id: validation.value.bookId,
    chapter: validation.value.chapter,
    verse_ref: validation.value.verseRef,
    title: validation.value.title,
    content: validation.value.content,
    updated_at: new Date().toISOString(),
  };

  const endpoint = `${cfg.url}/rest/v1/reading_notes?id=eq.${encodeURIComponent(id)}`;
  const data = await requestAuthenticatedJson<unknown>(cfg, options, (accessToken) =>
    requestJson<unknown>(endpoint, {
      method: "PATCH",
      headers: buildSupabaseHeaders(cfg.anonKey, { Prefer: "return=representation" }, accessToken),
      body: JSON.stringify(payload),
      fetchImpl: options?.fetchImpl,
    }),
  );

  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("Catatan tidak ditemukan di server untuk diperbarui.");
  }

  const updated = parseReadingNoteFromApi(data[0]);
  await upsertCachedReadingNote(updated).catch(() => {});
  return updated;
}

/**
 * DELETE /rest/v1/reading_notes?id=eq.{id} — Deletes a reading note from
 * Supabase and removes it from the local SQLite cache.
 */
export async function deleteReadingNote(
  id: string,
  options?: ReadingNoteApiOptions,
): Promise<void> {
  if (!id.trim()) {
    throw new Error("ID catatan tidak valid.");
  }

  const cfg = resolveConfig(options);
  const endpoint = `${cfg.url}/rest/v1/reading_notes?id=eq.${encodeURIComponent(id)}`;
  await requestAuthenticatedJson<unknown>(cfg, options, (accessToken) =>
    requestJson<unknown>(endpoint, {
      method: "DELETE",
      headers: buildSupabaseHeaders(cfg.anonKey, undefined, accessToken),
      fetchImpl: options?.fetchImpl,
    }),
  );

  await deleteCachedReadingNote(id).catch(() => {});
}
