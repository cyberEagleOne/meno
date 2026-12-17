import {
  AUTH_SESSION_SETTING_KEY,
  SECURE_AUTH_SESSION_KEY,
  loadAuthSession,
  logoutAccount,
} from "../../data/accountRepository";
import { setSqlDriver, type SqlDriver, type SqlParam } from "../../data/sqlDriver";
import {
  deleteSecureItem,
  getSecureItem,
  setSecureItem,
  setSecureStorageDriver,
  type SecureStorageDriver,
} from "../secureStorage";

function createFakeSecureDriver(available = true): {
  driver: SecureStorageDriver;
  store: Map<string, string>;
} {
  const store = new Map<string, string>();
  return {
    store,
    driver: {
      async isAvailable() {
        return available;
      },
      async getItem(key: string) {
        return store.get(key) ?? null;
      },
      async setItem(key: string, value: string) {
        store.set(key, value);
      },
      async deleteItem(key: string) {
        store.delete(key);
      },
    },
  };
}

function createAppSettingsSqlDriver(): {
  driver: SqlDriver;
  settings: Map<string, string>;
} {
  const settings = new Map<string, string>();
  const driver: SqlDriver = {
    async exec() {},
    async run(sql: string, ...params: SqlParam[]) {
      if (sql.startsWith("INSERT INTO app_settings")) {
        settings.set(String(params[0]), String(params[1]));
      } else if (sql.includes("DELETE FROM app_settings WHERE key IN")) {
        for (const p of params) {
          settings.delete(String(p));
        }
      } else if (sql.includes("DELETE FROM app_settings WHERE key = ?")) {
        settings.delete(String(params[0]));
      }
    },
    async getFirst<T>(sql: string, ...params: SqlParam[]): Promise<T | null> {
      if (sql.includes("FROM app_settings WHERE key = ?")) {
        const value = settings.get(String(params[0]));
        return value !== undefined ? ({ value } as unknown as T) : null;
      }
      return null;
    },
    async getAll<T>(): Promise<T[]> {
      return [];
    },
    async transaction(task) {
      await task(driver);
    },
  };
  return { driver, settings };
}

describe("secureStorage", () => {
  afterEach(() => {
    setSecureStorageDriver(null);
    setSqlDriver(null);
  });

  it("reads, writes, and deletes items when secure storage is available", async () => {
    const { driver, store } = createFakeSecureDriver(true);
    setSecureStorageDriver(driver);

    expect(await setSecureItem("token_key", "secret-jwt")).toBe(true);
    expect(store.get("token_key")).toBe("secret-jwt");
    expect(await getSecureItem("token_key")).toBe("secret-jwt");

    await deleteSecureItem("token_key");
    expect(await getSecureItem("token_key")).toBeNull();
  });

  it("returns false/null when secure storage is unavailable", async () => {
    const { driver } = createFakeSecureDriver(false);
    setSecureStorageDriver(driver);

    expect(await setSecureItem("token_key", "secret-jwt")).toBe(false);
    expect(await getSecureItem("token_key")).toBeNull();
  });

  it("migrates legacy SQLite auth_session into secure storage and clears both on logout", async () => {
    const { driver: secureDriver, store } = createFakeSecureDriver(true);
    const { driver: sqlDriver, settings } = createAppSettingsSqlDriver();
    setSecureStorageDriver(secureDriver);
    setSqlDriver(sqlDriver);

    const legacySession = {
      accountId: 1,
      remoteUserId: "uuid-123",
      accessToken: "jwt-access-token",
      refreshToken: "jwt-refresh-token",
      expiresAt: Date.now() + 60_000,
      source: "supabase_auth",
    };
    settings.set(AUTH_SESSION_SETTING_KEY, JSON.stringify(legacySession));

    const loaded = await loadAuthSession();
    expect(loaded?.accessToken).toBe("jwt-access-token");
    // Migrated to SecureStore and removed from plaintext SQLite app_settings.
    expect(store.get(SECURE_AUTH_SESSION_KEY)).toBe(JSON.stringify(legacySession));
    expect(settings.has(AUTH_SESSION_SETTING_KEY)).toBe(false);

    await logoutAccount({ config: null });
    expect(store.has(SECURE_AUTH_SESSION_KEY)).toBe(false);
    expect(settings.has(AUTH_SESSION_SETTING_KEY)).toBe(false);
  });
});
