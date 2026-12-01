import { DatabaseSync } from "node:sqlite";

import {
  loadCurrentAccount,
  loginAccount,
  logoutAccount,
  signUpAccount,
} from "../accountRepository";
import { initProgressDb } from "../db";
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
    driver.close();
  });

  it("signs up a new user, persists session, and rejects duplicate emails", async () => {
    const user = await signUpAccount({
      name: "Cyril",
      email: "Cyril@Example.com",
      password: "password123",
      confirmPassword: "password123",
    });

    expect(user.name).toBe("Cyril");
    expect(user.email).toBe("cyril@example.com");

    const loaded = await loadCurrentAccount();
    expect(loaded?.id).toBe(user.id);
    expect(loaded?.email).toBe("cyril@example.com");

    await expect(
      signUpAccount({
        name: "Other",
        email: "cyril@example.com",
        password: "password123",
        confirmPassword: "password123",
      }),
    ).rejects.toThrow("Email sudah terdaftar");
  });

  it("logs out and logs back in with valid credentials only", async () => {
    await signUpAccount({
      name: "Cyril",
      email: "cyril@example.com",
      password: "password123",
      confirmPassword: "password123",
    });

    await logoutAccount();
    expect(await loadCurrentAccount()).toBeNull();

    await expect(
      loginAccount({ email: "cyril@example.com", password: "wrong" }),
    ).rejects.toThrow("Email atau kata sandi salah");

    const loggedIn = await loginAccount({
      email: "CYRIL@example.com",
      password: "password123",
    });
    expect(loggedIn.name).toBe("Cyril");
    expect((await loadCurrentAccount())?.id).toBe(loggedIn.id);
  });
});
