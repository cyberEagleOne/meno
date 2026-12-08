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

export function buildSupabaseHeaders(anonKey: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: anonKey,
    "Content-Type": "application/json",
    Accept: "application/json",
    ...extra,
  };

  // Legacy anon keys are JWTs (eyJ...) and work with Bearer auth;
  // newer sb_publishable_ keys must only be sent in the apikey header.
  if (anonKey.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${anonKey}`;
  }

  return headers;
}
