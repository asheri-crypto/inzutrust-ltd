import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let client: SupabaseClient | null = null;

/** Returns the single live Supabase client. Production data never falls back to local mocks. */
export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

export function describeSupabaseError(error: unknown): string {
  if (!error) return "Supabase request failed.";
  if (typeof error === "string") return error;
  if (typeof error === "object") {
    const candidate = error as { code?: string; message?: string; hint?: string; status?: number };
    if (candidate.code === "42501") {
      return "Supabase permission denied for the current anon role. Grant SELECT/INSERT/UPDATE on the public tables (see supabase/policies.sql).";
    }
    if (candidate.code === "PGRST205") {
      return `Supabase table not found: ${candidate.message ?? "verify the schema and PostgREST cache"}.`;
    }
    if (candidate.message) {
      return candidate.hint ? `${candidate.message} ${candidate.hint}` : candidate.message;
    }
  }
  return "Unable to reach Supabase. Check your connection and try again.";
}
