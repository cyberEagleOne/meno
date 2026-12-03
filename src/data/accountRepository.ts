import {
  generateSalt,
  hashPassword,
  normalizeEmail,
  type AccountUser,
  type LoginInput,
  type SignUpInput,
} from "../domain/account";
import { logger } from "../services/logger";
import { getAppSetting, resetUserReadingData, setAppSetting } from "./db";
import { getSqlDriver } from "./sqlDriver";

export const CURRENT_ACCOUNT_SETTING_KEY = "current_account_id";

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

export async function loadCurrentAccount(): Promise<AccountUser | null> {
  const sql = getSqlDriver();
  const storedId = await getAppSetting(CURRENT_ACCOUNT_SETTING_KEY);
  if (!storedId) return null;

  const accountId = Number(storedId);
  if (!Number.isInteger(accountId) || accountId <= 0) return null;

  const row = await sql.getFirst<UserRow>(
    "SELECT * FROM users WHERE id = ?",
    accountId,
  );
  return row ? toAccountUser(row) : null;
}

export async function signUpAccount(input: SignUpInput): Promise<AccountUser> {
  const sql = getSqlDriver();
  const name = input.name.trim();
  const email = normalizeEmail(input.email);

  const existing = await sql.getFirst<{ id: number }>(
    "SELECT id FROM users WHERE email = ?",
    email,
  );
  if (existing) {
    throw new Error("Email sudah terdaftar. Silakan masuk atau gunakan email lain.");
  }

  const salt = generateSalt();
  const passwordHash = hashPassword(input.password, salt);
  const createdAt = new Date().toISOString();

  await sql.run(
    "INSERT INTO users (name, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?)",
    name,
    email,
    passwordHash,
    salt,
    createdAt,
  );

  const created = await sql.getFirst<UserRow>(
    "SELECT * FROM users WHERE email = ?",
    email,
  );
  if (!created) {
    throw new Error("Akun berhasil dibuat, namun gagal memuat sesi.");
  }

  await resetUserReadingData();
  await setAppSetting(CURRENT_ACCOUNT_SETTING_KEY, String(created.id));
  logger.info("SECURITY_AUTH", "account_signup_success", { accountId: created.id });
  return toAccountUser(created);
}

export async function loginAccount(input: LoginInput): Promise<AccountUser> {
  const sql = getSqlDriver();
  const email = normalizeEmail(input.email);

  const row = await sql.getFirst<UserRow>(
    "SELECT * FROM users WHERE email = ?",
    email,
  );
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
  logger.info("SECURITY_AUTH", "account_login_success", { accountId: row.id });
  return toAccountUser(row);
}

export async function logoutAccount(): Promise<void> {
  const sql = getSqlDriver();
  await sql.run("DELETE FROM app_settings WHERE key = ?", CURRENT_ACCOUNT_SETTING_KEY);
  logger.info("SECURITY_AUTH", "account_logout_success");
}
