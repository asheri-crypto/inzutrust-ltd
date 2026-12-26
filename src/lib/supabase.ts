import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** Cooldown before retrying a Supabase project whose anon grants/RLS are not ready. */
const DEGRADED_KEY = "inzutrust:supabaseDegraded";
const DEGRADED_TTL_MS = 15 * 60 * 1000;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let client: SupabaseClient | null = null;
let degradedUntil = 0;

function readDegradedUntil(): number {
  if (typeof window !== "undefined") {
    try {
      return Number(window.localStorage.getItem(DEGRADED_KEY) ?? 0) || 0;
    } catch {
      // Storage may be unavailable.
    }
  }
  return degradedUntil;
}

export function isSupabaseDegraded(): boolean {
  return Date.now() < Math.max(degradedUntil, readDegradedUntil());
}

/** Pause remote calls after an auth/RLS/schema denial so the console stays clean. */
export function markSupabaseDegraded(ttlMs = DEGRADED_TTL_MS) {
  const until = Date.now() + ttlMs;
  degradedUntil = until;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DEGRADED_KEY, String(until));
    } catch {
      // Storage may be unavailable.
    }
  }
}

export function resetSupabaseDegraded() {
  degradedUntil = 0;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(DEGRADED_KEY);
    } catch {
      // Storage may be unavailable.
    }
  }
}

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured || isSupabaseDegraded()) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

/** True for 401/403/42501/PGRST205 — handled gracefully by the local ledger. */
export function isSupabasePermissionError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: string; status?: number; message?: string };
  if (
    candidate.code === "42501" ||
    candidate.code === "PGRST205" ||
    candidate.status === 401 ||
    candidate.status === 403
  ) {
    return true;
  }
  return /permission denied|Could not find the table|invalid api key|JWT/i.test(
    candidate.message ?? "",
  );
}
