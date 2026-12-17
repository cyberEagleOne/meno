import {
  AUTH_CALLBACK_URL,
  generateSalt,
  generateSessionToken,
  hashLocalPassword,
  isSessionExpired,
  normalizeEmail,
  validateEmailInput,
  validateNewPasswordInput,
  verifyPasswordHash,
  type AccountUser,
  type AuthCallbackPayload,
  type AuthSession,
  type LoginInput,
  type SignUpInput,
} from "../domain/account";
import {
  ApiHttpError,
  ApiNetworkError,
  requestJson,
  type FetchLike,
} from "../services/apiClient";
import { logger } from "../services/logger";
import {
  deleteSecureItem,
  getSecureItem,
  setSecureItem,
} from "../services/secureStorage";
import {
  buildSupabaseHeaders,
  getSupabaseConfig,
  type SupabaseConfig,
} from "../services/supabaseConfig";
import { getAppSetting, resetUserReadingData, setAppSetting } from "./db";
import { getSqlDriver } from "./sqlDriver";

export const CURRENT_ACCOUNT_SETTING_KEY = "current_account_id";
export const AUTH_SESSION_SETTING_KEY = "auth_session";
export const SECURE_AUTH_SESSION_KEY = "meno_auth_session";

const DEFAULT_SUPABASE_TTL_SEC = 3600;
const LOCAL_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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

interface SupabaseAuthUser {
  id?: string;
  email?: string;
  created_at?: string;
  user_metadata?: {
    name?: string;
  };
}

interface SupabaseAuthResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
  session?: {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    expires_at?: number;
    user?: SupabaseAuthUser;
  } | null;
  user?: SupabaseAuthUser | null;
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

function parseAuthSession(raw: string | null): AuthSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      typeof parsed.accountId !== "number" ||
      !Number.isInteger(parsed.accountId) ||
      parsed.accountId <= 0 ||
      typeof parsed.accessToken !== "string" ||
      !parsed.accessToken.trim() ||
      typeof parsed.expiresAt !== "number" ||
      (parsed.source !== "supabase_auth" && parsed.source !== "local_token")
    ) {
      return null;
    }
    return {
      accountId: parsed.accountId,
      remoteUserId: typeof parsed.remoteUserId === "string" ? parsed.remoteUserId : undefined,
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === "string" ? parsed.refreshToken : undefined,
      expiresAt: parsed.expiresAt,
      source: parsed.source,
    };
  } catch {
    return null;
  }
}

export async function loadAuthSession(): Promise<AuthSession | null> {
  const secureRaw = await getSecureItem(SECURE_AUTH_SESSION_KEY);
  const secureParsed = parseAuthSession(secureRaw);
  if (secureParsed) {
    return secureParsed;
  }

  const legacyRaw = await getAppSetting(AUTH_SESSION_SETTING_KEY);
  const legacyParsed = parseAuthSession(legacyRaw);
  if (!legacyParsed) {
    return null;
  }

  // Migrate legacy plaintext SQLite session into Keychain/Keystore when available.
  const migrated = await setSecureItem(SECURE_AUTH_SESSION_KEY, JSON.stringify(legacyParsed));
  if (migrated) {
    const sql = getSqlDriver();
    await sql.run("DELETE FROM app_settings WHERE key = ?", AUTH_SESSION_SETTING_KEY);
  }
  return legacyParsed;
}

async function saveAuthSession(session: AuthSession): Promise<void> {
  const serialized = JSON.stringify(session);
  const storedSecurely = await setSecureItem(SECURE_AUTH_SESSION_KEY, serialized);
  if (storedSecurely) {
    const sql = getSqlDriver();
    await sql.run("DELETE FROM app_settings WHERE key = ?", AUTH_SESSION_SETTING_KEY);
  } else {
    await setAppSetting(AUTH_SESSION_SETTING_KEY, serialized);
  }
  await setAppSetting(CURRENT_ACCOUNT_SETTING_KEY, String(session.accountId));
}

async function clearStoredSession(): Promise<void> {
  await deleteSecureItem(SECURE_AUTH_SESSION_KEY);
  const sql = getSqlDriver();
  await sql.run(
    "DELETE FROM app_settings WHERE key IN (?, ?)",
    AUTH_SESSION_SETTING_KEY,
    CURRENT_ACCOUNT_SETTING_KEY,
  );
}

function extractSupabaseSession(data: SupabaseAuthResponse | null): {
  accessToken: string | null;
  refreshToken: string | undefined;
  expiresAt: number;
  user: SupabaseAuthUser | null;
} {
  const sessionObj = data?.session ?? data;
  const accessToken =
    typeof sessionObj?.access_token === "string" && sessionObj.access_token.trim()
      ? sessionObj.access_token.trim()
      : null;
  const refreshToken =
    typeof sessionObj?.refresh_token === "string" && sessionObj.refresh_token.trim()
      ? sessionObj.refresh_token.trim()
      : undefined;

  let expiresAt = Date.now() + DEFAULT_SUPABASE_TTL_SEC * 1000;
  if (typeof sessionObj?.expires_at === "number" && Number.isFinite(sessionObj.expires_at)) {
    expiresAt =
      sessionObj.expires_at > 1e12 ? sessionObj.expires_at : sessionObj.expires_at * 1000;
  } else if (
    typeof sessionObj?.expires_in === "number" &&
    Number.isFinite(sessionObj.expires_in) &&
    sessionObj.expires_in > 0
  ) {
    expiresAt = Date.now() + sessionObj.expires_in * 1000;
  }

  const user = data?.user ?? data?.session?.user ?? null;
  return { accessToken, refreshToken, expiresAt, user };
}

function mapSupabaseAuthError(
  err: unknown,
  mode: "signup" | "login" | "recovery" | "resend",
): Error {
  if (!(err instanceof ApiHttpError)) {
    return err instanceof Error ? err : new Error("Autentikasi gagal.");
  }
  const msg = err.message.toLowerCase();

  if (err.status === 429 || msg.includes("rate_limit") || msg.includes("rate limit")) {
    return new Error(
      "Batas pengiriman email server sedang penuh. Tunggu beberapa saat sebelum mencoba lagi.",
    );
  }

  if (
    msg.includes("email_provider_disabled") ||
    msg.includes("email signups are disabled") ||
    msg.includes("signup_disabled") ||
    msg.includes("signups not allowed")
  ) {
    return new Error(
      "Provider Email sedang dinonaktifkan di Supabase. Aktifkan 'Enable Email provider' di Authentication → Providers.",
    );
  }

  if (mode === "signup") {
    if (msg.includes("already registered") || msg.includes("already exists")) {
      return new Error("Email sudah terdaftar. Silakan masuk atau gunakan email lain.");
    }
    if (msg.includes("weak_password") || msg.includes("password should be")) {
      return new Error("Kata sandi terlalu lemah. Gunakan minimal 6 karakter.");
    }
    if (msg.includes("email_address_invalid") || msg.includes("invalid email")) {
      return new Error("Format alamat email ditolak server. Periksa kembali email Anda.");
    }
    return new Error("Pendaftaran gagal. Periksa data Anda dan coba lagi.");
  }

  if (mode === "recovery") {
    return new Error("Gagal mengirim tautan atur ulang kata sandi. Coba beberapa saat lagi.");
  }

  if (mode === "resend") {
    return new Error("Gagal mengirim ulang email konfirmasi. Coba beberapa saat lagi.");
  }

  if (msg.includes("email not confirmed")) {
    return new Error("Email belum dikonfirmasi. Silakan cek kotak masuk Anda.");
  }
  if (err.status === 400 || err.status === 401 || msg.includes("invalid")) {
    return new Error("Email atau kata sandi salah.");
  }
  return new Error("Gagal masuk ke server. Coba lagi.");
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
  const session = await loadAuthSession();
  if (!session) return null;

  if (session.source === "local_token" && isSessionExpired(session, Date.now(), 0)) {
    await clearStoredSession();
    return null;
  }

  const row = await sql.getFirst<UserRow>("SELECT * FROM users WHERE id = ?", session.accountId);
  if (!row) {
    await clearStoredSession();
    return null;
  }
  return toAccountUser(row);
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
    let authData: SupabaseAuthResponse | null;
    try {
      const signUpUrl = `${cfg.url}/auth/v1/signup?redirect_to=${encodeURIComponent(AUTH_CALLBACK_URL)}`;
      authData = await requestJson<SupabaseAuthResponse>(signUpUrl, {
        method: "POST",
        headers: buildSupabaseHeaders(cfg.anonKey),
        body: JSON.stringify({
          email,
          password: input.password,
          data: { name },
        }),
        fetchImpl: options?.fetchImpl,
      });
    } catch (err: unknown) {
      throw mapSupabaseAuthError(err, "signup");
    }

    const { accessToken, refreshToken, expiresAt, user } = extractSupabaseSession(authData);
    if (!accessToken) {
      throw new Error(
        "Pendaftaran berhasil! Silakan konfirmasi email Anda terlebih dahulu sebelum masuk.",
      );
    }

    const salt = generateSalt();
    const localVerifier = hashLocalPassword(input.password, salt);
    const createdAt = user?.created_at ?? new Date().toISOString();
    const resolvedName = user?.user_metadata?.name?.trim() || name;

    const localSaved = await upsertLocalUser({
      name: resolvedName,
      email: normalizeEmail(user?.email ?? email),
      password_hash: localVerifier,
      password_salt: salt,
      created_at: createdAt,
    });

    await resetUserReadingData();
    await saveAuthSession({
      accountId: localSaved.id,
      remoteUserId: user?.id,
      accessToken,
      refreshToken,
      expiresAt,
      source: "supabase_auth",
    });

    logger.info("SECURITY_AUTH", "account_signup_success", {
      accountId: localSaved.id,
      source: "supabase_auth",
    });
    return toAccountUser(localSaved);
  }

  const existing = await sql.getFirst<{ id: number }>("SELECT id FROM users WHERE email = ?", email);
  if (existing) {
    throw new Error("Email sudah terdaftar. Silakan masuk atau gunakan email lain.");
  }

  const salt = generateSalt();
  const passwordHash = hashLocalPassword(input.password, salt);
  const createdAt = new Date().toISOString();

  const created = await upsertLocalUser({
    name,
    email,
    password_hash: passwordHash,
    password_salt: salt,
    created_at: createdAt,
  });

  await resetUserReadingData();
  await saveAuthSession({
    accountId: created.id,
    accessToken: generateSessionToken(),
    expiresAt: Date.now() + LOCAL_SESSION_TTL_MS,
    source: "local_token",
  });

  logger.info("SECURITY_AUTH", "account_signup_success", {
    accountId: created.id,
    source: "local_token",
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
  const previousSession = await loadAuthSession();

  if (cfg) {
    try {
      const loginUrl = `${cfg.url}/auth/v1/token?grant_type=password`;
      const authData = await requestJson<SupabaseAuthResponse>(loginUrl, {
        method: "POST",
        headers: buildSupabaseHeaders(cfg.anonKey),
        body: JSON.stringify({
          email,
          password: input.password,
        }),
        fetchImpl: options?.fetchImpl,
      });

      const { accessToken, refreshToken, expiresAt, user } = extractSupabaseSession(authData);
      if (!accessToken) {
        throw new Error("Server tidak mengembalikan token sesi.");
      }

      const salt = generateSalt();
      const localVerifier = hashLocalPassword(input.password, salt);
      const resolvedName =
        user?.user_metadata?.name?.trim() || email.split("@")[0] || "Pembaca";
      const createdAt = user?.created_at ?? new Date().toISOString();

      const localSaved = await upsertLocalUser({
        name: resolvedName,
        email: normalizeEmail(user?.email ?? email),
        password_hash: localVerifier,
        password_salt: salt,
        created_at: createdAt,
      });

      if (previousSession && previousSession.accountId !== localSaved.id) {
        await sql.run("DELETE FROM reading_notes_cache");
      }

      await saveAuthSession({
        accountId: localSaved.id,
        remoteUserId: user?.id,
        accessToken,
        refreshToken,
        expiresAt,
        source: "supabase_auth",
      });

      logger.info("SECURITY_AUTH", "account_login_success", {
        accountId: localSaved.id,
        source: "supabase_auth",
      });
      return toAccountUser(localSaved);
    } catch (err: unknown) {
      if (!(err instanceof ApiNetworkError)) {
        logger.warn("SECURITY_AUTH", "account_login_failed", {
          reason: err instanceof ApiHttpError ? `http_${err.status}` : "auth_error",
          source: "supabase_auth",
        });
        throw mapSupabaseAuthError(err, "login");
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

  if (!verifyPasswordHash(input.password, row.password_salt, row.password_hash)) {
    logger.warn("SECURITY_AUTH", "account_login_failed", { reason: "invalid_password" });
    throw new Error("Email atau kata sandi salah.");
  }

  if (previousSession && previousSession.accountId !== row.id) {
    await sql.run("DELETE FROM reading_notes_cache");
  }

  await saveAuthSession({
    accountId: row.id,
    accessToken: generateSessionToken(),
    expiresAt: Date.now() + LOCAL_SESSION_TTL_MS,
    source: "local_token",
  });

  logger.info("SECURITY_AUTH", "account_login_success", {
    accountId: row.id,
    source: "local_token",
  });
  return toAccountUser(row);
}

export async function refreshAuthSession(options?: AccountApiOptions): Promise<AuthSession> {
  const session = await loadAuthSession();
  if (!session || session.source !== "supabase_auth" || !session.refreshToken) {
    throw new Error("Sesi Anda telah berakhir. Silakan masuk kembali.");
  }

  const cfg = resolveAccountConfig(options);
  if (!cfg) {
    throw new Error("Konfigurasi Supabase (.env) belum diisi.");
  }

  try {
    const refreshUrl = `${cfg.url}/auth/v1/token?grant_type=refresh_token`;
    const authData = await requestJson<SupabaseAuthResponse>(refreshUrl, {
      method: "POST",
      headers: buildSupabaseHeaders(cfg.anonKey),
      body: JSON.stringify({ refresh_token: session.refreshToken }),
      fetchImpl: options?.fetchImpl,
    });

    const { accessToken, refreshToken, expiresAt, user } = extractSupabaseSession(authData);
    if (!accessToken) {
      throw new Error("Server tidak mengembalikan token baru.");
    }

    const updated: AuthSession = {
      accountId: session.accountId,
      remoteUserId: user?.id ?? session.remoteUserId,
      accessToken,
      refreshToken: refreshToken ?? session.refreshToken,
      expiresAt,
      source: "supabase_auth",
    };
    await saveAuthSession(updated);
    logger.info("SECURITY_AUTH", "account_token_refreshed", { accountId: session.accountId });
    return updated;
  } catch (err: unknown) {
    if (err instanceof ApiHttpError && (err.status === 400 || err.status === 401 || err.status === 403)) {
      await clearStoredSession();
      logger.warn("SECURITY_AUTH", "account_token_refresh_revoked", { status: err.status });
      throw new Error("Sesi Anda telah berakhir. Silakan masuk kembali.");
    }
    throw err;
  }
}

export async function getValidAccessToken(options?: AccountApiOptions): Promise<string> {
  const session = await loadAuthSession();
  if (!session) {
    throw new Error("Anda belum masuk. Silakan masuk terlebih dahulu.");
  }
  if (session.source !== "supabase_auth") {
    throw new Error("Sesi login online tidak aktif. Silakan masuk ulang saat terhubung internet.");
  }
  if (!isSessionExpired(session)) {
    return session.accessToken;
  }
  const refreshed = await refreshAuthSession(options);
  return refreshed.accessToken;
}

export async function logoutAccount(options?: AccountApiOptions): Promise<void> {
  const sql = getSqlDriver();
  const session = await loadAuthSession();
  const cfg = resolveAccountConfig(options);

  if (session?.source === "supabase_auth" && cfg && session.accessToken) {
    try {
      await requestJson<unknown>(`${cfg.url}/auth/v1/logout`, {
        method: "POST",
        headers: buildSupabaseHeaders(cfg.anonKey, undefined, session.accessToken),
        fetchImpl: options?.fetchImpl,
      });
    } catch {
      // Logout should always succeed locally even if network/token revocation fails.
    }
  }

  await clearStoredSession();
  await sql.run("DELETE FROM reading_notes_cache");
  logger.info("SECURITY_AUTH", "account_logout_success");
}

function requireValidEmailAndConfig(email: string, options?: AccountApiOptions): {
  normalizedEmail: string;
  cfg: SupabaseConfig;
} {
  const check = validateEmailInput(email);
  if (!check.valid) {
    throw new Error(check.error ?? "Masukkan alamat email yang valid.");
  }
  const cfg = resolveAccountConfig(options);
  if (!cfg) {
    throw new Error("Fitur ini membutuhkan koneksi server Supabase (.env).");
  }
  return { normalizedEmail: normalizeEmail(email), cfg };
}

/** Requests a Supabase Auth password reset email (`POST /auth/v1/recover`). */
export async function requestPasswordReset(
  email: string,
  options?: AccountApiOptions,
): Promise<void> {
  const { normalizedEmail, cfg } = requireValidEmailAndConfig(email, options);
  const recoverUrl = `${cfg.url}/auth/v1/recover?redirect_to=${encodeURIComponent(AUTH_CALLBACK_URL)}`;
  try {
    await requestJson<unknown>(recoverUrl, {
      method: "POST",
      headers: buildSupabaseHeaders(cfg.anonKey),
      body: JSON.stringify({ email: normalizedEmail }),
      fetchImpl: options?.fetchImpl,
    });
  } catch (err: unknown) {
    throw mapSupabaseAuthError(err, "recovery");
  }
  logger.info("SECURITY_AUTH", "account_password_reset_requested");
}

/** Resends the Supabase Auth signup confirmation email (`POST /auth/v1/resend`). */
export async function resendConfirmationEmail(
  email: string,
  options?: AccountApiOptions,
): Promise<void> {
  const { normalizedEmail, cfg } = requireValidEmailAndConfig(email, options);
  const resendUrl = `${cfg.url}/auth/v1/resend?redirect_to=${encodeURIComponent(AUTH_CALLBACK_URL)}`;
  try {
    await requestJson<unknown>(resendUrl, {
      method: "POST",
      headers: buildSupabaseHeaders(cfg.anonKey),
      body: JSON.stringify({ type: "signup", email: normalizedEmail }),
      fetchImpl: options?.fetchImpl,
    });
  } catch (err: unknown) {
    throw mapSupabaseAuthError(err, "resend");
  }
  logger.info("SECURITY_AUTH", "account_confirmation_resent");
}

/** Completes an email confirmation / magic-link callback using the access token from `meno://auth/callback`. */
export async function completeAuthCallback(
  payload: AuthCallbackPayload,
  options?: AccountApiOptions,
): Promise<AccountUser> {
  const cfg = resolveAccountConfig(options);
  if (!cfg) {
    throw new Error("Konfigurasi Supabase (.env) belum diisi.");
  }

  const remoteUser = await requestJson<SupabaseAuthUser>(`${cfg.url}/auth/v1/user`, {
    method: "GET",
    headers: buildSupabaseHeaders(cfg.anonKey, undefined, payload.accessToken),
    fetchImpl: options?.fetchImpl,
  });

  const resolvedEmail = normalizeEmail(remoteUser?.email ?? "");
  if (!resolvedEmail) {
    throw new Error("Gagal membaca profil akun dari tautan verifikasi.");
  }

  const resolvedName =
    remoteUser?.user_metadata?.name?.trim() || resolvedEmail.split("@")[0] || "Pembaca";
  const createdAt = remoteUser?.created_at ?? new Date().toISOString();
  const salt = generateSalt();
  const placeholderVerifier = hashLocalPassword(generateSessionToken(), salt);

  const localSaved = await upsertLocalUser({
    name: resolvedName,
    email: resolvedEmail,
    password_hash: placeholderVerifier,
    password_salt: salt,
    created_at: createdAt,
  });

  const expiresAt =
    Date.now() + (payload.expiresIn ?? DEFAULT_SUPABASE_TTL_SEC) * 1000;

  await saveAuthSession({
    accountId: localSaved.id,
    remoteUserId: remoteUser?.id,
    accessToken: payload.accessToken,
    refreshToken: payload.refreshToken,
    expiresAt,
    source: "supabase_auth",
  });

  logger.info("SECURITY_AUTH", "account_callback_login_success", {
    accountId: localSaved.id,
    type: payload.type,
  });
  return toAccountUser(localSaved);
}

/** Updates the user's password via Supabase Auth recovery token (`PUT /auth/v1/user`) and signs in. */
export async function updateRecoveredPassword(
  payload: AuthCallbackPayload,
  newPassword: string,
  confirmPassword: string,
  options?: AccountApiOptions,
): Promise<AccountUser> {
  const check = validateNewPasswordInput(newPassword, confirmPassword);
  if (!check.valid) {
    throw new Error(check.error ?? "Kata sandi baru belum valid.");
  }

  const cfg = resolveAccountConfig(options);
  if (!cfg) {
    throw new Error("Konfigurasi Supabase (.env) belum diisi.");
  }

  const updatedUser = await requestJson<SupabaseAuthUser>(`${cfg.url}/auth/v1/user`, {
    method: "PUT",
    headers: buildSupabaseHeaders(cfg.anonKey, undefined, payload.accessToken),
    body: JSON.stringify({ password: newPassword }),
    fetchImpl: options?.fetchImpl,
  });

  const resolvedEmail = normalizeEmail(updatedUser?.email ?? "");
  if (!resolvedEmail) {
    throw new Error("Kata sandi diperbarui, silakan masuk dengan kata sandi baru Anda.");
  }

  const resolvedName =
    updatedUser?.user_metadata?.name?.trim() || resolvedEmail.split("@")[0] || "Pembaca";
  const createdAt = updatedUser?.created_at ?? new Date().toISOString();
  const salt = generateSalt();
  const localVerifier = hashLocalPassword(newPassword, salt);

  const localSaved = await upsertLocalUser({
    name: resolvedName,
    email: resolvedEmail,
    password_hash: localVerifier,
    password_salt: salt,
    created_at: createdAt,
  });

  const expiresAt =
    Date.now() + (payload.expiresIn ?? DEFAULT_SUPABASE_TTL_SEC) * 1000;

  await saveAuthSession({
    accountId: localSaved.id,
    remoteUserId: updatedUser?.id,
    accessToken: payload.accessToken,
    refreshToken: payload.refreshToken,
    expiresAt,
    source: "supabase_auth",
  });

  logger.info("SECURITY_AUTH", "account_password_reset_completed", {
    accountId: localSaved.id,
  });
  return toAccountUser(localSaved);
}
