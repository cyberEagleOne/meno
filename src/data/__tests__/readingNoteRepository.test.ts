import { AUTH_SESSION_SETTING_KEY } from "../accountRepository";
import { initProgressDb, setAppSetting } from "../db";
import {
  createReadingNote,
  deleteReadingNote,
  fetchReadingNotes,
  loadReadingNotesWithFallback,
  updateReadingNote,
} from "../readingNoteRepository";
import { setSqlDriver } from "../sqlDriver";
import { ApiHttpError, ApiJsonError, type FetchLike } from "../../services/apiClient";
import { createMemoryDriver } from "./support/memoryDriver";

const TEST_CONFIG = {
  url: "https://example.supabase.co",
  anonKey: "test-anon-key",
};
const TEST_TOKEN = "jwt_user_token_123";

function mockResponse(body: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  } as unknown as Response;
}

describe("readingNoteRepository API & persistence integration", () => {
  beforeEach(async () => {
    setSqlDriver(createMemoryDriver());
    await initProgressDb();
  });

  afterEach(() => {
    setSqlDriver(null);
  });

  it("1. accepts valid model data on GET", async () => {
    let authHeader: string | undefined;
    const fetchMock: FetchLike = async (_input, init) => {
      authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
      return mockResponse(
        JSON.stringify([
          {
            id: "n1",
            book_id: "Yohanes",
            chapter: 3,
            verse_ref: "16",
            title: "Kasih Terbesar",
            content: "Allah mengasihi dunia.",
            created_at: "2026-12-08T07:00:00.000Z",
            updated_at: "2026-12-08T07:00:00.000Z",
          },
        ]),
      );
    };

    const notes = await fetchReadingNotes({
      config: TEST_CONFIG,
      accessToken: TEST_TOKEN,
      fetchImpl: fetchMock,
    });
    expect(authHeader).toBe(`Bearer ${TEST_TOKEN}`);
    expect(notes).toHaveLength(1);
    expect(notes[0].title).toBe("Kasih Terbesar");
    expect(notes[0].bookId).toBe("Yohanes");
  });

  it("2. rejects invalid model returned by API", async () => {
    const fetchMock: FetchLike = async () =>
      mockResponse(
        JSON.stringify([
          {
            id: "n1",
            book_id: "",
            chapter: "bukan-angka",
            title: "Judul",
          },
        ]),
      );

    await expect(
      fetchReadingNotes({ config: TEST_CONFIG, accessToken: TEST_TOKEN, fetchImpl: fetchMock }),
    ).rejects.toThrow("tidak lengkap");
  });

  it("3. handles API success for POST, PATCH, and DELETE", async () => {
    const calls: { method: string; url: string; auth?: string }[] = [];
    const sampleRow = {
      id: "note_123",
      book_id: "Kejadian",
      chapter: 1,
      verse_ref: "1",
      title: "Awal Penciptaan",
      content: "Pada mulanya Allah menciptakan langit dan bumi.",
      created_at: "2026-12-08T07:00:00.000Z",
      updated_at: "2026-12-08T07:00:00.000Z",
    };

    const fetchMock: FetchLike = async (input, init) => {
      const method = init?.method ?? "GET";
      const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
      calls.push({ method, url: String(input), auth });
      if (method === "POST") {
        return mockResponse(JSON.stringify([sampleRow]), 201);
      }
      if (method === "PATCH") {
        return mockResponse(
          JSON.stringify([{ ...sampleRow, title: "Awal Penciptaan (Edit)" }]),
          200,
        );
      }
      if (method === "DELETE") {
        return mockResponse("", 204);
      }
      return mockResponse(JSON.stringify([]));
    };

    const created = await createReadingNote(
      {
        bookId: "Kejadian",
        chapter: 1,
        verseRef: "1",
        title: "Awal Penciptaan",
        content: "Pada mulanya Allah menciptakan langit dan bumi.",
      },
      { config: TEST_CONFIG, accessToken: TEST_TOKEN, fetchImpl: fetchMock },
    );
    expect(created.id).toBe("note_123");

    const updated = await updateReadingNote(
      "note_123",
      {
        bookId: "Kejadian",
        chapter: 1,
        verseRef: "1",
        title: "Awal Penciptaan (Edit)",
        content: "Pada mulanya Allah menciptakan langit dan bumi.",
      },
      { config: TEST_CONFIG, accessToken: TEST_TOKEN, fetchImpl: fetchMock },
    );
    expect(updated.title).toBe("Awal Penciptaan (Edit)");

    await deleteReadingNote("note_123", {
      config: TEST_CONFIG,
      accessToken: TEST_TOKEN,
      fetchImpl: fetchMock,
    });

    expect(calls.map((c) => c.method)).toEqual(["POST", "PATCH", "DELETE"]);
    expect(calls.every((c) => c.auth === `Bearer ${TEST_TOKEN}`)).toBe(true);
  });

  it("4. returns empty array when API returns empty data", async () => {
    const fetchEmptyArray: FetchLike = async () => mockResponse("[]", 200);
    const fetchEmptyBody: FetchLike = async () => mockResponse("", 200);

    await expect(
      fetchReadingNotes({
        config: TEST_CONFIG,
        accessToken: TEST_TOKEN,
        fetchImpl: fetchEmptyArray,
      }),
    ).resolves.toEqual([]);
    await expect(
      fetchReadingNotes({
        config: TEST_CONFIG,
        accessToken: TEST_TOKEN,
        fetchImpl: fetchEmptyBody,
      }),
    ).resolves.toEqual([]);
  });

  it("5. throws ApiHttpError on HTTP failure status", async () => {
    const fetchMock: FetchLike = async () => mockResponse("Internal Server Error", 500);

    await expect(
      fetchReadingNotes({ config: TEST_CONFIG, accessToken: TEST_TOKEN, fetchImpl: fetchMock }),
    ).rejects.toBeInstanceOf(ApiHttpError);
  });

  it("6. throws ApiJsonError when response body is malformed JSON", async () => {
    const fetchMock: FetchLike = async () => mockResponse("<html>Not JSON</html>", 200);

    await expect(
      fetchReadingNotes({ config: TEST_CONFIG, accessToken: TEST_TOKEN, fetchImpl: fetchMock }),
    ).rejects.toBeInstanceOf(ApiJsonError);
  });

  it("requires an authenticated session token and auto-refreshes on 401", async () => {
    await expect(
      fetchReadingNotes({ config: TEST_CONFIG, fetchImpl: async () => mockResponse("[]") }),
    ).rejects.toThrow("belum masuk");

    await setAppSetting(
      AUTH_SESSION_SETTING_KEY,
      JSON.stringify({
        accountId: 1,
        remoteUserId: "uuid-1",
        accessToken: "jwt_old",
        refreshToken: "jwt_refresh_1",
        expiresAt: Date.now() + 300_000,
        source: "supabase_auth",
      }),
    );

    const seenAuthHeaders: string[] = [];
    const fetchMock: FetchLike = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/token?grant_type=refresh_token")) {
        return mockResponse(
          JSON.stringify({
            access_token: "jwt_new",
            refresh_token: "jwt_refresh_2",
            expires_in: 3600,
          }),
        );
      }
      const auth = (init?.headers as Record<string, string> | undefined)?.Authorization ?? "";
      seenAuthHeaders.push(auth);
      if (auth === "Bearer jwt_old") {
        return mockResponse("Unauthorized", 401);
      }
      return mockResponse("[]", 200);
    };

    const notes = await fetchReadingNotes({ config: TEST_CONFIG, fetchImpl: fetchMock });
    expect(notes).toEqual([]);
    expect(seenAuthHeaders).toEqual(["Bearer jwt_old", "Bearer jwt_new"]);
  });

  it("falls back to local SQLite cache when online API fails", async () => {
    const onlineFetch: FetchLike = async () =>
      mockResponse(
        JSON.stringify([
          {
            id: "cached_1",
            book_id: "Mazmur",
            chapter: 119,
            verse_ref: "105",
            title: "Pelita Bagi Kakiku",
            content: "Firman-Mu itu pelita bagi kakiku.",
            created_at: "2026-12-08T07:00:00.000Z",
            updated_at: "2026-12-08T07:00:00.000Z",
          },
        ]),
      );

    const onlineResult = await loadReadingNotesWithFallback({
      config: TEST_CONFIG,
      accessToken: TEST_TOKEN,
      fetchImpl: onlineFetch,
    });
    expect(onlineResult.source).toBe("online_api");
    expect(onlineResult.notes).toHaveLength(1);

    const offlineFetch: FetchLike = async () => {
      throw new Error("Network request failed");
    };

    const offlineResult = await loadReadingNotesWithFallback({
      config: TEST_CONFIG,
      accessToken: TEST_TOKEN,
      fetchImpl: offlineFetch,
    });
    expect(offlineResult.source).toBe("local_cache");
    expect(offlineResult.notes).toHaveLength(1);
    expect(offlineResult.notes[0].id).toBe("cached_1");
    expect(offlineResult.error).toBeDefined();
  });
});
