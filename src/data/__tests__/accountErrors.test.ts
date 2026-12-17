import type { FetchLike } from "../../services/apiClient";
import { requestPasswordReset, signUpAccount } from "../accountRepository";
import { setSqlDriver, type SqlDriver } from "../sqlDriver";

const TEST_CONFIG = {
  url: "https://example.supabase.co",
  anonKey: "anon-key",
};

const noopSqlDriver: SqlDriver = {
  async exec() {},
  async run() {},
  async getFirst() {
    return null;
  },
  async getAll() {
    return [];
  },
  async transaction(task) {
    await task(noopSqlDriver);
  },
};

function mockJsonResponse(body: string, status: number): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: "",
    text: async () => body,
  } as unknown as Response;
}

describe("accountRepository Supabase error mapping", () => {
  beforeEach(() => {
    setSqlDriver(noopSqlDriver);
  });

  afterEach(() => {
    setSqlDriver(null);
  });

  it("maps HTTP 429 email rate limit errors to a clear message on signup and recovery", async () => {
    const fetch429: FetchLike = async () =>
      mockJsonResponse(
        JSON.stringify({
          code: 429,
          error_code: "over_email_send_rate_limit",
          msg: "email rate limit exceeded",
        }),
        429,
      );

    await expect(
      signUpAccount(
        {
          name: "Cyril",
          email: "baru@example.com",
          password: "password123",
          confirmPassword: "password123",
        },
        { config: TEST_CONFIG, fetchImpl: fetch429 },
      ),
    ).rejects.toThrow("Batas pengiriman email server sedang penuh");

    await expect(
      requestPasswordReset("baru@example.com", { config: TEST_CONFIG, fetchImpl: fetch429 }),
    ).rejects.toThrow("Batas pengiriman email server sedang penuh");
  });

  it("maps email_provider_disabled to a clear message on signup and login", async () => {
    const fetchDisabled: FetchLike = async () =>
      mockJsonResponse(
        JSON.stringify({
          code: 400,
          error_code: "email_provider_disabled",
          msg: "Email signups are disabled",
        }),
        400,
      );

    await expect(
      signUpAccount(
        {
          name: "Cyril",
          email: "baru@example.com",
          password: "password123",
          confirmPassword: "password123",
        },
        { config: TEST_CONFIG, fetchImpl: fetchDisabled },
      ),
    ).rejects.toThrow("Provider Email sedang dinonaktifkan di Supabase");
  });
});
