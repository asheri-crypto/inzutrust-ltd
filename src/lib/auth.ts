import {
  fetchRows,
  insertRow,
  makeCode,
  normalizeNationalId,
  normalizePhone,
  phoneKey,
  randomDigits,
  userRole,
  type TrustScoreRow,
  type UserRow,
} from "@/lib/data";

export const SESSION_KEY = "inzutrust:session";

export interface Session {
  userId: string;
  role: "tenant" | "owner";
  fullName: string;
  phone: string;
  ownerInviteCode: string | null;
}

export interface RegisterInput {
  full_name: string;
  phone: string;
  national_id: string;
  tin_number?: string;
  email?: string;
  role: "tenant" | "owner";
  consent: boolean;
}

export interface AuthResult {
  session: Session | null;
  error: string | null;
}

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (!parsed.userId || !parsed.role || !parsed.fullName || !parsed.phone) return null;
    return {
      userId: parsed.userId,
      role: parsed.role === "owner" ? "owner" : "tenant",
      fullName: parsed.fullName,
      phone: parsed.phone,
      ownerInviteCode: parsed.ownerInviteCode ?? null,
    };
  } catch {
    return null;
  }
}

export function writeSession(session: Session | null) {
  if (typeof window === "undefined") return;
  try {
    if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage may be unavailable in restricted browsing modes.
  }
}

export function sessionFromUser(user: UserRow): Session {
  return {
    userId: user.id,
    role: userRole(user),
    fullName: user.full_name,
    phone: user.phone,
    ownerInviteCode: user.owner_invite_code,
  };
}

/** Looks up the caller's real record in Supabase users by +250 phone number. */
export async function loginByPhone(phone: string): Promise<AuthResult> {
  const key = phoneKey(phone);
  if (!/^2507\d{8}$/.test(key)) {
    return { session: null, error: "Enter a valid Rwandan phone number (+250 7XX XXX XXX)." };
  }
  const { rows, error } = await fetchRows<UserRow>("users", { limit: 500 });
  if (error) return { session: null, error };
  const match = rows.find((row) => phoneKey(row.phone) === key);
  if (!match) {
    return {
      session: null,
      error: "No account found for this phone number. Register a new account to continue.",
    };
  }
  const session = sessionFromUser(match);
  writeSession(session);
  return { session, error: null };
}

/** Registers a verified user in Supabase users + trust_scores with a baseline passport. */
export async function registerAccount(input: RegisterInput): Promise<AuthResult> {
  if (!input.full_name.trim()) return { session: null, error: "Full name is required." };
  const phone = normalizePhone(input.phone);
  if (!/^\+250 7\d{2} \d{3} \d{3}$/.test(phone)) {
    return { session: null, error: "Enter a valid Rwandan phone number (+250 7XX XXX XXX)." };
  }
  const nationalId = normalizeNationalId(input.national_id);
  if (!/^\d{16}$/.test(nationalId)) {
    return { session: null, error: "National ID must contain exactly 16 digits." };
  }
  const tin = normalizeNationalId(input.tin_number ?? "");
  if (tin && !/^\d{6,14}$/.test(tin)) {
    return { session: null, error: "RDB TIN must contain 6 to 14 digits." };
  }
  if (!input.consent) {
    return { session: null, error: "Law N° 058/2021 privacy consent is required." };
  }

  const existing = await fetchRows<UserRow>("users", { limit: 500 });
  if (existing.error) return { session: null, error: existing.error };
  const key = phoneKey(phone);
  if (existing.rows.some((row) => phoneKey(row.phone) === key)) {
    return { session: null, error: "An account already exists for this phone number. Please log in." };
  }
  if (existing.rows.some((row) => normalizeNationalId(row.national_id) === nationalId)) {
    return { session: null, error: "An account already exists for this National ID." };
  }

  const ownerInviteCode = input.role === "owner" ? `OWN-RW-${randomDigits(4)}` : null;
  const { row: user, error: userError } = await insertRow<UserRow>("users", {
    full_name: input.full_name.trim(),
    phone,
    national_id: nationalId,
    email: input.email?.trim() || null,
    tin_number: tin || null,
    kyc_status: "verified",
    owner_invite_code: ownerInviteCode,
  });
  if (userError || !user) return { session: null, error: userError ?? "Could not create user." };

  const { error: scoreError } = await insertRow<TrustScoreRow>("trust_scores", {
    user_id: user.id,
    total_score: 70,
    tier: input.role === "owner" ? "Bronze — New Owner" : "Bronze — New Tenant",
    passport_code: makeCode("INZ", 6),
    updated_at: new Date().toISOString(),
  });
  if (scoreError) return { session: null, error: scoreError };

  const session = sessionFromUser(user);
  writeSession(session);
  return { session, error: null };
}
