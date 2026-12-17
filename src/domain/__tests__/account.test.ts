import {
  generateSalt,
  generateSessionToken,
  hashLocalPassword,
  hashPassword,
  isSessionExpired,
  normalizeEmail,
  parseAuthCallbackUrl,
  sha256Hex,
  validateEmailInput,
  validateLoginInput,
  validateNewPasswordInput,
  validateSignUpInput,
  verifyPasswordHash,
} from "../account";

describe("account domain", () => {
  it("normalizes email addresses", () => {
    expect(normalizeEmail("  Cyril@Example.COM ")).toBe("cyril@example.com");
  });

  it("computes standard SHA-256 digests", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("hashes passwords with distinct salts", () => {
    const s1 = generateSalt();
    const s2 = generateSalt();
    expect(s1).not.toBe(s2);
    expect(hashPassword("secret123", s1)).toBe(hashPassword("secret123", s1));
    expect(hashPassword("secret123", s1)).not.toBe(hashPassword("secret123", s2));
  });

  it("validates sign-up inputs", () => {
    expect(
      validateSignUpInput({
        name: "A",
        email: "a@b.com",
        password: "password1",
        confirmPassword: "password1",
      }).valid,
    ).toBe(false);

    expect(
      validateSignUpInput({
        name: "Cyril",
        email: "invalid-email",
        password: "password1",
        confirmPassword: "password1",
      }).valid,
    ).toBe(false);

    expect(
      validateSignUpInput({
        name: "Cyril",
        email: "cyril@example.com",
        password: "123",
        confirmPassword: "123",
      }).valid,
    ).toBe(false);

    expect(
      validateSignUpInput({
        name: "Cyril",
        email: "cyril@example.com",
        password: "password1",
        confirmPassword: "password2",
      }).valid,
    ).toBe(false);

    expect(
      validateSignUpInput({
        name: "Cyril",
        email: "cyril@example.com",
        password: "password1",
        confirmPassword: "password1",
      }),
    ).toEqual({ valid: true });
  });

  it("validates login inputs", () => {
    expect(validateLoginInput({ email: "bad", password: "123" }).valid).toBe(false);
    expect(validateLoginInput({ email: "a@b.com", password: "" }).valid).toBe(false);
    expect(validateLoginInput({ email: "a@b.com", password: "secret" })).toEqual({ valid: true });
    expect(validateEmailInput("bad-email").valid).toBe(false);
    expect(validateEmailInput(" User@Example.com ")).toEqual({ valid: true });
  });

  it("generates distinct session tokens, stretched local hashes, and checks expiry", () => {
    const t1 = generateSessionToken();
    const t2 = generateSessionToken();
    expect(t1.startsWith("meno_tok_")).toBe(true);
    expect(t1).not.toBe(t2);

    const salt = generateSalt();
    const stretched = hashLocalPassword("secret123", salt, 10);
    expect(stretched.startsWith("v2$10$")).toBe(true);
    expect(verifyPasswordHash("secret123", salt, stretched)).toBe(true);
    expect(verifyPasswordHash("wrong", salt, stretched)).toBe(false);

    const legacy = hashPassword("secret123", salt);
    expect(verifyPasswordHash("secret123", salt, legacy)).toBe(true);

    expect(isSessionExpired({ expiresAt: 100_000 }, 50_000, 30_000)).toBe(false);
    expect(isSessionExpired({ expiresAt: 100_000 }, 75_000, 30_000)).toBe(true);
    expect(isSessionExpired({ expiresAt: Number.NaN }, 0, 0)).toBe(true);
  });

  it("parses Supabase auth callback URLs and validates new password inputs", () => {
    expect(parseAuthCallbackUrl("https://example.com/#access_token=abc")).toBeNull();
    expect(parseAuthCallbackUrl("meno://auth/callback#type=recovery")).toBeNull();

    expect(
      parseAuthCallbackUrl(
        "meno://auth/callback#access_token=jwt123&refresh_token=ref456&expires_in=3600&type=recovery",
      ),
    ).toEqual({
      accessToken: "jwt123",
      refreshToken: "ref456",
      expiresIn: 3600,
      type: "recovery",
    });

    expect(validateNewPasswordInput("12345", "12345").valid).toBe(false);
    expect(validateNewPasswordInput("secret1", "secret2").valid).toBe(false);
    expect(validateNewPasswordInput("secret1", "secret1")).toEqual({ valid: true });
  });
});
