export interface AccountUser {
  id: number;
  name: string;
  email: string;
  createdAt: string;
}

export type AuthSessionSource = "supabase_auth" | "local_token";

export interface AuthSession {
  accountId: number;
  remoteUserId?: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  source: AuthSessionSource;
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export const AUTH_CALLBACK_URL = "meno://auth/callback";

export interface AuthCallbackPayload {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  type: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmailInput(email: string): ValidationResult {
  if (!EMAIL_REGEX.test(normalizeEmail(email))) {
    return { valid: false, error: "Masukkan alamat email yang valid." };
  }
  return { valid: true };
}

export function validateNewPasswordInput(
  password: string,
  confirmPassword: string,
): ValidationResult {
  if (password.length < 6) {
    return { valid: false, error: "Kata sandi minimal 6 karakter." };
  }
  if (password !== confirmPassword) {
    return { valid: false, error: "Konfirmasi kata sandi tidak cocok." };
  }
  return { valid: true };
}

/** Parses Supabase Auth redirect fragment/query parameters from `meno://auth/callback#...`. */
export function parseAuthCallbackUrl(url: string): AuthCallbackPayload | null {
  if (!url || !url.startsWith(AUTH_CALLBACK_URL)) {
    return null;
  }

  const hashIdx = url.indexOf("#");
  const queryIdx = url.indexOf("?");
  const rawFragment = hashIdx >= 0 ? url.slice(hashIdx + 1) : "";
  const rawQuery =
    queryIdx >= 0 ? url.slice(queryIdx + 1, hashIdx >= 0 ? hashIdx : undefined) : "";

  const params = new URLSearchParams(rawFragment || rawQuery);
  if (!rawFragment && rawQuery) {
    // Already parsed query.
  } else if (rawFragment && rawQuery) {
    const qParams = new URLSearchParams(rawQuery);
    qParams.forEach((value, key) => {
      if (!params.has(key)) params.set(key, value);
    });
  }

  const accessToken = params.get("access_token")?.trim();
  if (!accessToken) {
    return null;
  }

  const refreshToken = params.get("refresh_token")?.trim() || undefined;
  const rawExpiresIn = Number(params.get("expires_in"));
  const expiresIn = Number.isFinite(rawExpiresIn) && rawExpiresIn > 0 ? rawExpiresIn : undefined;
  const type = params.get("type")?.trim().toLowerCase() || "signup";

  return {
    accessToken,
    refreshToken,
    expiresIn,
    type,
  };
}

export function validateSignUpInput(input: SignUpInput): ValidationResult {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);

  if (name.length < 2) {
    return { valid: false, error: "Nama lengkap minimal 2 karakter." };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { valid: false, error: "Masukkan alamat email yang valid." };
  }
  if (input.password.length < 6) {
    return { valid: false, error: "Kata sandi minimal 6 karakter." };
  }
  if (input.password !== input.confirmPassword) {
    return { valid: false, error: "Konfirmasi kata sandi tidak cocok." };
  }
  return { valid: true };
}

export function validateLoginInput(input: LoginInput): ValidationResult {
  const email = normalizeEmail(input.email);

  if (!EMAIL_REGEX.test(email)) {
    return { valid: false, error: "Masukkan alamat email yang valid." };
  }
  if (input.password.length === 0) {
    return { valid: false, error: "Masukkan kata sandi." };
  }
  return { valid: true };
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function encodeUtf8(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

/** Pure-TypeScript SHA-256 hex digest for offline password verification in Hermes & Jest. */
export function sha256Hex(input: string): string {
  const msg = encodeUtf8(input);
  const bitLen = msg.length * 8;
  const paddedLen = Math.ceil((msg.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(msg);
  padded[msg.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, "0"))
    .join("");
}

export function generateSalt(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function generateSessionToken(): string {
  return `meno_tok_${generateSalt(32)}`;
}

export function hashPassword(password: string, salt: string): string {
  return sha256Hex(`${salt}:${password}`);
}

const LOCAL_HASH_PREFIX = "v2";
const LOCAL_HASH_ROUNDS = 1000;

/** Key-stretched local password digest for offline verification fallback. */
export function hashLocalPassword(password: string, salt: string, rounds = LOCAL_HASH_ROUNDS): string {
  let digest = sha256Hex(`${salt}:${password}`);
  for (let i = 1; i < rounds; i++) {
    digest = sha256Hex(`${salt}:${digest}`);
  }
  return `${LOCAL_HASH_PREFIX}$${rounds}$${digest}`;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function verifyPasswordHash(password: string, salt: string, storedHash: string): boolean {
  if (storedHash.startsWith(`${LOCAL_HASH_PREFIX}$`)) {
    const parts = storedHash.split("$");
    const rounds = Number(parts[1]);
    if (parts.length !== 3 || !Number.isInteger(rounds) || rounds < 1) {
      return false;
    }
    const candidate = hashLocalPassword(password, salt, rounds);
    return constantTimeEqual(candidate, storedHash);
  }
  return constantTimeEqual(hashPassword(password, salt), storedHash);
}

export function isSessionExpired(
  session: Pick<AuthSession, "expiresAt">,
  nowMs: number = Date.now(),
  bufferMs: number = 30_000,
): boolean {
  return !Number.isFinite(session.expiresAt) || nowMs + bufferMs >= session.expiresAt;
}
