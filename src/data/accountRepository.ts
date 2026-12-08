import {
  generateSalt,
  hashPassword,
  normalizeEmail,
  type AccountUser,
  type LoginInput,
  type SignUpInput,
} from "../domain/account";
import { ApiNetworkError, requestJson, type FetchLike } from "../services/apiClient";
import { logger } from "../services/logger";
import {
  buildSupabaseHeaders,
  getSupabaseConfig,
  type SupabaseConfig,
} from "../services/supabaseConfig";
import { getAppSetting, resetUserReadingData, setAppSetting } from "./db";
import { getSqlDriver } from "./sqlDriver";

export const CURRENT_ACCOUNT_SETTING_KEY = "current_account_id";

export interface AccountApiOptions {
  config?: SupabaseConfig | null;
  fetchImpl?: FetchLike;
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  password_salt: string;
  created_at: string;
}

function toAccountUser(row: UserRow): AccountUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
  };
}

function resolveAccountConfig(options?: AccountApiOptions): SupabaseConfig | null {
  return options?.config !== undefined ? options.config : getSupabaseConfig();
}

async function upsertLocalUser(row: {
  name: string;
  email: string;
  password_hash: string;
  password_salt: string;
  created_at: string;
}): Promise<UserRow> {
  const sql = getSqlDriver();
  await sql.run(
    `INSERT INTO users (name, email, password_hash, password_salt, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET
       name = excluded.name,
       password_hash = excluded.password_hash,
       password_salt = excluded.password_salt`,
    row.name,
    row.email,
    row.password_hash,
    row.password_salt,
    row.created_at,
  );

  const saved = await sql.getFirst<UserRow>("SELECT * FROM users WHERE email = ?", row.email);
  if (!saved) {
    throw new Error("Akun berhasil dibuat, namun gagal memuat sesi.");
  }
  return saved;
}

export async function loadCurrentAccount(): Promise<AccountUser | null> {
  const sql = getSqlDriver();
  const storedId = await getAppSetting(CURRENT_ACCOUNT_SETTING_KEY);
  if (!storedId) return null;

  const accountId = Number(storedId);
  if (!Number.isInteger(accountId) || accountId <= 0) return null;

  const row = await sql.getFirst<UserRow>("SELECT * FROM users WHERE id = ?", accountId);
  return row ? toAccountUser(row) : null;
}

export async function signUpAccount(
  input: SignUpInput,
  options?: AccountApiOptions,
): Promise<AccountUser> {
  const sql = getSqlDriver();
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  const cfg = resolveAccountConfig(options);

  if (cfg) {
    const checkUrl = `${cfg.url}/rest/v1/users?email=eq.${encodeURIComponent(email)}&select=id`;
    const existingRemote = await requestJson<{ id: number }[]>(checkUrl, {
      method: "GET",
      headers: buildSupabaseHeaders(cfg.anonKey),
      fetchImpl: options?.fetchImpl,
    });

    if (Array.isArray(existingRemote) && existingRemote.length > 0) {
      throw new Error("Email sudah terdaftar. Silakan masuk atau gunakan email lain.");
    }

    const salt = generateSalt();
    const passwordHash = hashPassword(input.password, salt);
    const createdAt = new Date().toISOString();

    const insertUrl = `${cfg.url}/rest/v1/users`;
    const remoteCreated = await requestJson<UserRow[]>(insertUrl, {
      method: "POST",
      headers: buildSupabaseHeaders(cfg.anonKey, { Prefer: "return=representation" }),
      body: JSON.stringify({
        name,
        email,
        password_hash: passwordHash,
        password_salt: salt,
        created_at: createdAt,
      }),
      fetchImpl: options?.fetchImpl,
    });

    const remoteRow = Array.isArray(remoteCreated) ? remoteCreated[0] : undefined;
    if (!remoteRow) {
      throw new Error("Server tidak mengembalikan data akun baru.");
    }

    const localSaved = await upsertLocalUser({
      name: remoteRow.name,
      email: remoteRow.email,
      password_hash: remoteRow.password_hash,
      password_salt: remoteRow.password_salt,
      created_at: remoteRow.created_at,
    });

    await resetUserReadingData();
    await setAppSetting(CURRENT_ACCOUNT_SETTING_KEY, String(localSaved.id));
    logger.info("SECURITY_AUTH", "account_signup_success", {
      accountId: localSaved.id,
      source: "supabase_online",
    });
    return toAccountUser(localSaved);
  }

  const existing = await sql.getFirst<{ id: number }>("SELECT id FROM users WHERE email = ?", email);
  if (existing) {
    throw new Error("Email sudah terdaftar. Silakan masuk atau gunakan email lain.");
  }

  const salt = generateSalt();
  const passwordHash = hashPassword(input.password, salt);
  const createdAt = new Date().toISOString();

  const created = await upsertLocalUser({
    name,
    email,
    password_hash: passwordHash,
    password_salt: salt,
    created_at: createdAt,
  });

  await resetUserReadingData();
  await setAppSetting(CURRENT_ACCOUNT_SETTING_KEY, String(created.id));
  logger.info("SECURITY_AUTH", "account_signup_success", {
    accountId: created.id,
    source: "local_sqlite",
  });
  return toAccountUser(created);
}

export async function loginAccount(
  input: LoginInput,
  options?: AccountApiOptions,
): Promise<AccountUser> {
  const sql = getSqlDriver();
  const email = normalizeEmail(input.email);
  const cfg = resolveAccountConfig(options);

  if (cfg) {
    try {
      const url = `${cfg.url}/rest/v1/users?email=eq.${encodeURIComponent(email)}&select=*`;
      const remoteRows = await requestJson<UserRow[]>(url, {
        method: "GET",
        headers: buildSupabaseHeaders(cfg.anonKey),
        fetchImpl: options?.fetchImpl,
      });

      const remote = Array.isArray(remoteRows) ? remoteRows[0] : undefined;
      if (!remote) {
        logger.warn("SECURITY_AUTH", "account_login_failed", {
          reason: "not_found",
          source: "supabase_online",
        });
        throw new Error("Email atau kata sandi salah.");
      }

      const candidateHash = hashPassword(input.password, remote.password_salt);
      if (candidateHash !== remote.password_hash) {
        logger.warn("SECURITY_AUTH", "account_login_failed", {
          reason: "invalid_password",
          source: "supabase_online",
        });
        throw new Error("Email atau kata sandi salah.");
      }

      const localSaved = await upsertLocalUser({
        name: remote.name,
        email: remote.email,
        password_hash: remote.password_hash,
        password_salt: remote.password_salt,
        created_at: remote.created_at,
      });

      await setAppSetting(CURRENT_ACCOUNT_SETTING_KEY, String(localSaved.id));
      logger.info("SECURITY_AUTH", "account_login_success", {
        accountId: localSaved.id,
        source: "supabase_online",
      });
      return toAccountUser(localSaved);
    } catch (err: unknown) {
      // Fall back to local SQLite only when the device is offline/unreachable.
      if (!(err instanceof ApiNetworkError)) {
        throw err;
      }
      logger.warn("SECURITY_AUTH", "account_login_offline_fallback", {
        reason: err.message,
      });
    }
  }

  const row = await sql.getFirst<UserRow>("SELECT * FROM users WHERE email = ?", email);
  if (!row) {
    logger.warn("SECURITY_AUTH", "account_login_failed", { reason: "not_found" });
    throw new Error("Email atau kata sandi salah.");
  }

  const candidateHash = hashPassword(input.password, row.password_salt);
  if (candidateHash !== row.password_hash) {
    logger.warn("SECURITY_AUTH", "account_login_failed", { reason: "invalid_password" });
    throw new Error("Email atau kata sandi salah.");
  }

  await setAppSetting(CURRENT_ACCOUNT_SETTING_KEY, String(row.id));
  logger.info("SECURITY_AUTH", "account_login_success", {
    accountId: row.id,
    source: "local_sqlite",
  });
  return toAccountUser(row);
}

export async function logoutAccount(): Promise<void> {
  const sql = getSqlDriver();
  await sql.run("DELETE FROM app_settings WHERE key = ?", CURRENT_ACCOUNT_SETTING_KEY);
  logger.info("SECURITY_AUTH", "account_logout_success");
}
