import { logger } from "./logger";

export class ApiHttpError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiHttpError";
    this.status = status;
  }
}

export class ApiJsonError extends Error {
  constructor(message: string = "Respons server bukan JSON yang valid.") {
    super(message);
    this.name = "ApiJsonError";
  }
}

export class ApiNetworkError extends Error {
  constructor(message: string = "Tidak dapat terhubung ke server. Periksa koneksi internet Anda.") {
    super(message);
    this.name = "ApiNetworkError";
  }
}

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface RequestJsonOptions extends RequestInit {
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Performs an HTTP request with timeout protection, typed HTTP/network/JSON
 * errors, and structured runtime logging under API_INTEGRATION.
 */
export async function requestJson<T>(url: string, options: RequestJsonOptions = {}): Promise<T | null> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch, ...fetchInit } = options;
  const method = (fetchInit.method ?? "GET").toUpperCase();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetchImpl(url, {
      ...fetchInit,
      signal: controller.signal,
    });
  } catch (err: unknown) {
    clearTimeout(timer);
    const isAbort = err instanceof Error && err.name === "AbortError";
    const error = new ApiNetworkError(
      isAbort
        ? `Permintaan ${method} melebihi batas waktu (${timeoutMs} ms).`
        : "Tidak dapat terhubung ke server. Periksa koneksi internet Anda.",
    );
    logger.error("API_INTEGRATION", "api_network_failure", error, { method, url });
    throw error;
  }

  clearTimeout(timer);

  if (!response.ok) {
    let serverMsg = `HTTP ${response.status}`;
    try {
      const errText = await response.text();
      if (errText) {
        serverMsg = `${serverMsg}: ${errText.slice(0, 160)}`;
      }
    } catch {
      // Ignore secondary read failure on error body.
    }
    const httpError = new ApiHttpError(response.status, serverMsg);
    logger.error("API_INTEGRATION", "api_http_failure", httpError, {
      method,
      url,
      status: response.status,
    });
    throw httpError;
  }

  if (response.status === 204) {
    return null;
  }

  let rawText: string;
  try {
    rawText = await response.text();
  } catch (err: unknown) {
    const netErr = new ApiNetworkError("Gagal membaca respons dari server.");
    logger.error("API_INTEGRATION", "api_read_failure", err, { method, url });
    throw netErr;
  }

  if (!rawText.trim()) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawText) as T;
    logger.info("API_INTEGRATION", "api_request_success", {
      method,
      status: response.status,
    });
    return parsed;
  } catch (err: unknown) {
    const jsonErr = new ApiJsonError("Data dari server rusak atau bukan JSON yang valid.");
    logger.error("API_INTEGRATION", "api_json_parse_failure", err, { method, url });
    throw jsonErr;
  }
}
