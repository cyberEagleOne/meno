export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * Reads Supabase connection settings from Expo public environment variables.
 * Returns null when not configured so the app gracefully runs offline.
 */
export function getSupabaseConfig(): SupabaseConfig | null {
  const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();

  if (!url || !anonKey) {
    return null;
  }

  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function buildSupabaseHeaders(
  anonKey: string,
  extra?: Record<string, string>,
  accessToken?: string | null,
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: anonKey,
    "Content-Type": "application/json",
    Accept: "application/json",
    ...extra,
  };

  const trimmedToken = accessToken?.trim();
  if (trimmedToken) {
    headers.Authorization = `Bearer ${trimmedToken}`;
  } else if (anonKey.startsWith("eyJ")) {
    // Legacy anon keys are JWTs (eyJ...) and work with Bearer auth when no
    // user access token is supplied; sb_publishable_ keys only use apikey.
    headers.Authorization = `Bearer ${anonKey}`;
  }

  return headers;
}
