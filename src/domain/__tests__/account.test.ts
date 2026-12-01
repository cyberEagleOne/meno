import {
  generateSalt,
  hashPassword,
  normalizeEmail,
  sha256Hex,
  validateLoginInput,
  validateSignUpInput,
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
  });
});
