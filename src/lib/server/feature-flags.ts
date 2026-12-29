import { getServerSupabase } from "@/lib/server/config";
import { findDoc, insertDoc, updateDoc } from "@/lib/server/store";

export const FEATURE_FLAG_KEYS = [
  "phone_only_signup",
  "ussd_gatouche_menu",
  "bank_integrity_portal",
  "require_strict_nida",
] as const;

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number];

export interface FeatureFlagState {
  key: FeatureFlagKey;
  label: string;
  description: string;
  is_enabled: boolean;
  updated_at: string | null;
  source: "system_feature_flags" | "supabase_envelope" | "default";
}

interface FlagDefault {
  label: string;
  description: string;
  is_enabled: boolean;
}

const DEFAULTS: Record<FeatureFlagKey, FlagDefault> = {
  phone_only_signup: {
    label: "Phone-only signup",
    description: "Allow new tenants to start with phone OTP before full NIDA onboarding.",
    is_enabled: false,
  },
  ussd_gatouche_menu: {
    label: "USSD *801*909# Gatouche menu",
    description: "Expose the USSD Gatouche trust check menu on Africa's Talking callback.",
    is_enabled: true,
  },
  bank_integrity_portal: {
    label: "Bank Integrity Portal",
    description: "Show the bank verification & integrity certificate portal to partner accounts.",
    is_enabled: true,
  },
  require_strict_nida: {
    label: "Require strict NIDA verification",
    description: "Reject registration until the national ID passes strict eKYC verification.",
    is_enabled: false,
  },
};

interface LiveFlagRow {
  flag_key?: string;
  label?: string | null;
  description?: string | null;
  is_enabled?: boolean | null;
  updated_at?: string | null;
}

function isFlagKey(value: string): value is FeatureFlagKey {
  return (FEATURE_FLAG_KEYS as readonly string[]).includes(value);
}

function isPermissionOrMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return ["42501", "PGRST205", "PGRST204", "42P01"].includes(error.code ?? "")
    || (error.message ?? "").includes("permission denied")
    || (error.message ?? "").includes("Could not find the table");
}

async function readLiveFlagTable(): Promise<Map<FeatureFlagKey, LiveFlagRow> | null> {
  try {
    const { data, error } = await getServerSupabase().from("system_feature_flags").select("*");
    if (error) {
      if (isPermissionOrMissing(error)) return null;
      throw new Error(error.message);
    }
    const map = new Map<FeatureFlagKey, LiveFlagRow>();
    for (const row of (data ?? []) as LiveFlagRow[]) {
      if (row.flag_key && isFlagKey(row.flag_key)) map.set(row.flag_key, row);
    }
    return map;
  } catch (e) {
    if (e instanceof Error && (isPermissionOrMissing({ message: e.message }) || e.message.includes("permission denied"))) return null;
    throw e;
  }
}

/** Reads live flags from public.system_feature_flags; falls back to persistent Supabase SYS:flag records when anon grants are absent. */
export async function loadFeatureFlags(): Promise<{ flags: FeatureFlagState[]; source: FeatureFlagState["source"]; error: string | null }> {
  const live = await readLiveFlagTable();
  if (live) {
    return {
      flags: FEATURE_FLAG_KEYS.map((key) => {
        const row = live.get(key);
        const base = DEFAULTS[key];
        return {
          key,
          label: row?.label?.trim() || base.label,
          description: row?.description?.trim() || base.description,
          is_enabled: Boolean(row?.is_enabled),
          updated_at: row?.updated_at ?? null,
          source: "system_feature_flags",
        };
      }),
      source: "system_feature_flags",
      error: null,
    };
  }

  try {
    const flags = await Promise.all(FEATURE_FLAG_KEYS.map(async (key): Promise<FeatureFlagState> => {
      const base = DEFAULTS[key];
      const doc = await findDoc<{ is_enabled?: boolean; updated_at?: string }>("flag", key);
      return {
        key,
        label: base.label,
        description: base.description,
        is_enabled: doc ? Boolean(doc.data.is_enabled) : base.is_enabled,
        updated_at: doc?.created_at ?? null,
        source: doc ? "supabase_envelope" : "default",
      };
    }));
    return { flags, source: "supabase_envelope", error: null };
  } catch (e) {
    return {
      flags: FEATURE_FLAG_KEYS.map((key) => ({ key, ...DEFAULTS[key], updated_at: null, source: "default" as const })),
      source: "default",
      error: e instanceof Error ? e.message : "Could not load feature flags.",
    };
  }
}

/** Toggles a flag live with no redeploy; writes to system_feature_flags when permitted, else to the Supabase fallback store. */
export async function setFeatureFlag(key: FeatureFlagKey, enabled: boolean): Promise<{ flag: FeatureFlagState | null; error: string | null }> {
  if (!isFlagKey(key)) return { flag: null, error: "Unknown feature flag." };
  const base = DEFAULTS[key];
  const updatedAt = new Date().toISOString();
  const live = await readLiveFlagTable();
  if (live) {
    const { error } = await getServerSupabase()
      .from("system_feature_flags")
      .upsert({ flag_key: key, label: base.label, description: base.description, is_enabled: enabled, updated_at: updatedAt }, { onConflict: "flag_key" });
    if (!error) {
      return {
        flag: { key, ...base, is_enabled: enabled, updated_at: updatedAt, source: "system_feature_flags" },
        error: null,
      };
    }
    if (!isPermissionOrMissing(error)) return { flag: null, error: error.message };
  }

  const existing = await findDoc<{ is_enabled?: boolean; updated_at?: string }>("flag", key);
  const data = { flag_key: key, label: base.label, description: base.description, is_enabled: enabled, updated_at: updatedAt };
  if (existing) {
    const { error } = await updateDoc("flag", existing.id, { status: "active", data });
    if (error) return { flag: null, error };
    return {
      flag: { key, ...base, is_enabled: enabled, updated_at: updatedAt, source: "supabase_envelope" },
      error: null,
    };
  }
  const { error } = await insertDoc({ collection: "flag", userId: "", ref: key, status: "active", data });
  if (error) return { flag: null, error };
  return {
    flag: { key, ...base, is_enabled: enabled, updated_at: updatedAt, source: "supabase_envelope" },
    error: null,
  };
}
