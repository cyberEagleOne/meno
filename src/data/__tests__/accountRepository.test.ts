import { DatabaseSync } from "node:sqlite";

import {
  AUTH_SESSION_SETTING_KEY,
  getValidAccessToken,
  loadAuthSession,
  loadCurrentAccount,
  loginAccount,
  logoutAccount,
  refreshAuthSession,
  signUpAccount,
} from "../accountRepository";
import { initProgressDb, setAppSetting } from "../db";
import { setSqlDriver, type SqlDriver, type SqlParam } from "../sqlDriver";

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

describe("accountRepository", () => {
  let driver: ReturnType<typeof openInMemorySqliteDriver>;

  beforeEach(async () => {
    driver = openInMemorySqliteDriver();
    setSqlDriver(driver);
    await initProgressDb();
  });

  afterEach(() => {
    setSqlDriver(null);
    driver.close();
  });

  it("signs up locally with a local session token, rejects expired sessions, and rejects duplicate emails", async () => {
    const user = await signUpAccount(
      {
        name: "Cyril",
        email: "Cyril@Example.com",
        password: "password123",
        confirmPassword: "password123",
      },
      { config: null },
    );

    expect(user.name).toBe("Cyril");
    expect(user.email).toBe("cyril@example.com");

    const loaded = await loadCurrentAccount();
    expect(loaded?.id).toBe(user.id);

    const session = await loadAuthSession();
    expect(session?.source).toBe("local_token");
    expect(session?.accessToken.startsWith("meno_tok_")).toBe(true);

    // Expired local token must invalidate the session.
    await setAppSetting(
      AUTH_SESSION_SETTING_KEY,
      JSON.stringify({ ...session, expiresAt: Date.now() - 1000 }),
    );
    expect(await loadCurrentAccount()).toBeNull();

    await expect(
      signUpAccount(
        {
          name: "Other",
          email: "cyril@example.com",
          password: "password123",
          confirmPassword: "password123",
        },
        { config: null },
      ),
    ).rejects.toThrow("Email sudah terdaftar");
  });

  it("logs out and logs back in locally with valid credentials only", async () => {
    await signUpAccount(
      {
        name: "Cyril",
        email: "cyril@example.com",
        password: "password123",
        confirmPassword: "password123",
      },
      { config: null },
    );

    await logoutAccount({ config: null });
    expect(await loadCurrentAccount()).toBeNull();
    expect(await loadAuthSession()).toBeNull();

    await expect(
      loginAccount({ email: "cyril@example.com", password: "wrong" }, { config: null }),
    ).rejects.toThrow("Email atau kata sandi salah");

    const loggedIn = await loginAccount(
      {
        email: "CYRIL@example.com",
        password: "password123",
      },
      { config: null },
    );
    expect(loggedIn.name).toBe("Cyril");
    expect((await loadCurrentAccount())?.id).toBe(loggedIn.id);
  });

  it("signs up, logs in, refreshes JWT, revokes on logout via Supabase Auth, and falls back offline", async () => {
    const authUsers = new Map<string, { id: string; email: string; password: string; name: string }>();
    const authCalls: { url: string; authHeader?: string }[] = [];

    const fetchMock = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      authCalls.push({ url, authHeader: headers.Authorization });

      if (url.includes("/auth/v1/signup")) {
        const body = JSON.parse(String(init?.body)) as {
          email: string;
          password: string;
          data?: { name?: string };
        };
        if (authUsers.has(body.email)) {
          return {
            ok: false,
            status: 422,
            text: async () => JSON.stringify({ msg: "User already registered" }),
          } as unknown as Response;
        }
        const created = {
          id: "uuid-siril-1",
          email: body.email,
          password: body.password,
          name: body.data?.name ?? "User",
        };
        authUsers.set(body.email, created);
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              access_token: "jwt_access_1",
              refresh_token: "jwt_refresh_1",
              expires_in: 3600,
              user: {
                id: created.id,
                email: created.email,
                created_at: "2026-12-11T10:00:00.000Z",
                user_metadata: { name: created.name },
              },
            }),
        } as unknown as Response;
      }

      if (url.endsWith("/auth/v1/token?grant_type=password")) {
        const body = JSON.parse(String(init?.body)) as { email: string; password: string };
        const found = authUsers.get(body.email);
        if (!found || found.password !== body.password) {
          return {
            ok: false,
            status: 400,
            text: async () => JSON.stringify({ error_description: "Invalid login credentials" }),
          } as unknown as Response;
        }
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              access_token: "jwt_access_2",
              refresh_token: "jwt_refresh_2",
              expires_in: 3600,
              user: {
                id: found.id,
                email: found.email,
                created_at: "2026-12-11T10:00:00.000Z",
                user_metadata: { name: found.name },
              },
            }),
        } as unknown as Response;
      }

      if (url.endsWith("/auth/v1/token?grant_type=refresh_token")) {
        const body = JSON.parse(String(init?.body)) as { refresh_token: string };
        if (body.refresh_token !== "jwt_refresh_2") {
          return {
            ok: false,
            status: 400,
            text: async () => JSON.stringify({ error: "invalid_grant" }),
          } as unknown as Response;
        }
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              access_token: "jwt_access_3",
              refresh_token: "jwt_refresh_3",
              expires_in: 3600,
              user: {
                id: "uuid-siril-1",
                email: "siril@example.com",
              },
            }),
        } as unknown as Response;
      }

      if (url.endsWith("/auth/v1/logout")) {
        return {
          ok: true,
          status: 204,
          text: async () => "",
        } as unknown as Response;
      }

      throw new Error(`Unexpected URL ${url}`);
    };

    const config = { url: "https://example.supabase.co", anonKey: "sb_publishable_test" };

    const signedUp = await signUpAccount(
      {
        name: "Siril Online",
        email: "siril@example.com",
        password: "password123",
        confirmPassword: "password123",
      },
      { config, fetchImpl: fetchMock },
    );
    expect(signedUp.email).toBe("siril@example.com");
    expect(await getValidAccessToken({ config, fetchImpl: fetchMock })).toBe("jwt_access_1");

    await logoutAccount({ config, fetchImpl: fetchMock });
    expect(authCalls.some((c) => c.url.endsWith("/auth/v1/logout") && c.authHeader === "Bearer jwt_access_1")).toBe(true);

    // Wrong password against Supabase Auth must not fall back to local cache.
    await expect(
      loginAccount(
        { email: "siril@example.com", password: "wrong-password" },
        { config, fetchImpl: fetchMock },
      ),
    ).rejects.toThrow("Email atau kata sandi salah");

    const loggedInOnline = await loginAccount(
      { email: "siril@example.com", password: "password123" },
      { config, fetchImpl: fetchMock },
    );
    expect(loggedInOnline.name).toBe("Siril Online");

    // Force expiry to verify automatic refresh token rotation.
    const currentSession = await loadAuthSession();
    await setAppSetting(
      AUTH_SESSION_SETTING_KEY,
      JSON.stringify({ ...currentSession, expiresAt: Date.now() - 1000 }),
    );
    expect(await getValidAccessToken({ config, fetchImpl: fetchMock })).toBe("jwt_access_3");

    // Revoked refresh token clears local session.
    await expect(
      refreshAuthSession({
        config,
        fetchImpl: async () =>
          ({
            ok: false,
            status: 401,
            text: async () => JSON.stringify({ error: "invalid_grant" }),
          }) as unknown as Response,
      }),
    ).rejects.toThrow("Sesi Anda telah berakhir");
    expect(await loadAuthSession()).toBeNull();

    // Offline fallback verifies local stretched password hash and issues local token.
    const loggedInOfflineFallback = await loginAccount(
      { email: "siril@example.com", password: "password123" },
      {
        config,
        fetchImpl: async () => {
          throw new Error("Offline");
        },
      },
    );
    expect(loggedInOfflineFallback.email).toBe("siril@example.com");
    expect((await loadAuthSession())?.source).toBe("local_token");
  });
});
