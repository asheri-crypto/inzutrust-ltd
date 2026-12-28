import { normalizeNationalId, phoneKey } from "@/lib/data";

export function isValidRwandaPhone(value: string): boolean {
  return /^2507\d{8}$/.test(phoneKey(value));
}

export function canonicalPhone(value: string): string {
  return `+250 ${phoneKey(value).slice(3, 6)} ${phoneKey(value).slice(6, 9)} ${phoneKey(value).slice(9)}`;
}

export function canonicalPhoneCompact(value: string): string {
  const key = phoneKey(value);
  return key.startsWith("250") ? `+${key}` : value.trim();
}

export interface IdValidation {
  valid: boolean;
  reason: string | null;
}

/** Structural validation for Rwanda's 16-digit National ID (does not claim NIDA registry check). */
export function validateNationalIdFormat(value: string): IdValidation {
  const nid = normalizeNationalId(value);
  if (nid.length !== 16) return { valid: false, reason: "National ID must contain exactly 16 digits." };
  const birthYear = Number(nid.slice(0, 4));
  const maxYear = new Date().getFullYear();
  if (birthYear < 1930 || birthYear > maxYear) {
    return { valid: false, reason: "National ID birth-year prefix (first 4 digits) is invalid." };
  }
  if (/^(\d)\1{15}$/.test(nid)) {
    return { valid: false, reason: "National ID cannot be a single repeated digit." };
  }
  return { valid: true, reason: null };
}

export function validateTinFormat(value: string): IdValidation {
  const tin = normalizeNationalId(value);
  if (!tin) return { valid: true, reason: null };
  if (!/^\d{9}$/.test(tin) && !/^\d{6,14}$/.test(tin)) {
    return { valid: false, reason: "RDB TIN must be numeric (6 to 14 digits; standard RRA TIN is 9 digits)." };
  }
  if (/^(\d)\1+$/.test(tin)) return { valid: false, reason: "TIN cannot be a single repeated digit." };
  return { valid: true, reason: null };
}

export function maskNationalId(value: string | null | undefined): string {
  const nid = normalizeNationalId(value ?? "");
  if (nid.length !== 16) return "Not provided";
  return `${nid.slice(0, 4)}********${nid.slice(12)}`;
}

export interface NidaResult {
  method: "nida_api" | "format_check";
  verified: boolean;
  detail: string;
}

/**
 * Calls a configured NIDA eKYC endpoint when NIDA_API_URL and NIDA_API_KEY are set.
 * NIDA integration requires an official partnership/API contract; without credentials
 * the system performs format checks only and labels them honestly.
 */
export async function verifyNidaIdentity(nationalId: string, fullName: string): Promise<NidaResult> {
  const url = process.env.NIDA_API_URL ?? "";
  const key = process.env.NIDA_API_KEY ?? "";
  if (url && key) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "x-api-key": key },
        body: JSON.stringify({ national_id: nationalId, full_name: fullName }),
      });
      if (!res.ok) return { method: "nida_api", verified: false, detail: `NIDA endpoint returned HTTP ${res.status}.` };
      const body = (await res.json()) as { verified?: boolean; match?: boolean; full_name?: string };
      const ok = body.verified ?? body.match ?? false;
      return {
        method: "nida_api",
        verified: Boolean(ok),
        detail: ok ? "Verified live against NIDA eKYC endpoint." : "NIDA endpoint did not confirm identity match.",
      };
    } catch (e) {
      return {
        method: "nida_api",
        verified: false,
        detail: e instanceof Error ? e.message : "NIDA endpoint unreachable.",
      };
    }
  }
  const fmt = validateNationalIdFormat(nationalId);
  return {
    method: "format_check",
    verified: fmt.valid,
    detail: fmt.valid
      ? "National ID structural format verified (NIDA eKYC API credentials not configured)."
      : fmt.reason ?? "Invalid National ID format.",
  };
}

export async function verifyTinWithRegistry(tin: string): Promise<{ verified: boolean; method: string }> {
  const clean = normalizeNationalId(tin);
  if (!clean) return { verified: false, method: "none" };
  const url = process.env.RRA_TIN_API_URL ?? process.env.RDB_TIN_API_URL ?? "";
  const key = process.env.RRA_TIN_API_KEY ?? process.env.RDB_API_KEY ?? "";
  if (url && key) {
    try {
      const res = await fetch(`${url.replace(/\/$/, "")}/${encodeURIComponent(clean)}`, {
        headers: { Authorization: `Bearer ${key}`, "x-api-key": key },
      });
      if (res.ok) {
        const body = (await res.json()) as { active?: boolean; verified?: boolean };
        return { verified: body.active ?? body.verified ?? true, method: "registry_api" };
      }
      return { verified: false, method: "registry_api" };
    } catch {
      return { verified: false, method: "registry_api" };
    }
  }
  return { verified: validateTinFormat(clean).valid, method: "format_check" };
}
