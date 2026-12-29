import { executiveRole, normalizeNationalId, normalizePhone, userRole, type TrustScoreRow, type UserRow } from "@/lib/data";
import type { Role } from "@/lib/navigation";

export const SESSION_KEY = "inzutrust:session";

export interface Session {
  token: string;
  expiresAt: string;
  userId: string;
  role: Role;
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
  user?: UserRow | null;
  score?: TrustScoreRow | null;
  error: string | null;
}

export interface OtpRequestResult {
  ok: boolean;
  phone: string;
  sandbox: boolean;
  devCode?: string;
  message: string;
  expiresAt?: string;
  error: string | null;
}

export interface RegisterOtpResult {
  needsOtp: boolean;
  phone: string;
  sandbox: boolean;
  devCode?: string;
  message: string;
  error: string | null;
}

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    // Reject legacy unsigned localStorage sessions and expired tokens.
    if (!parsed.token || !parsed.userId || !parsed.role || !parsed.fullName || !parsed.phone) return null;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() < Date.now()) return null;
    return {
      token: parsed.token,
      expiresAt: parsed.expiresAt ?? new Date(Date.now() + 7 * 86_400_000).toISOString(),
      userId: parsed.userId,
      role: ["owner", "tenant", "super_admin", "developer"].includes(parsed.role)
        ? (parsed.role as Role)
        : "tenant",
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

export function sessionFromUser(user: UserRow, token: string, expiresAt: string): Session {
  return {
    token,
    expiresAt,
    userId: user.id,
    role: executiveRole(user) ?? userRole(user),
    fullName: user.full_name,
    phone: user.phone,
    ownerInviteCode: user.owner_invite_code,
  };
}

/** Authenticated fetch against INZUTRUST Next.js API routes (HMAC Bearer token). */
export async function apiFetch<T = Record<string, unknown>>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const session = readSession();
  const headers = new Headers(init.headers ?? {});
  if (!headers.has("Content-Type") && init.body !== undefined) headers.set("Content-Type", "application/json");
  if (session?.token) headers.set("Authorization", `Bearer ${session.token}`);

  const res = await fetch(path, { ...init, headers, cache: init.cache ?? "no-store" });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    body = { error: text.slice(0, 200) || `Request failed (HTTP ${res.status})` };
  }

  if (!res.ok) {
    const err = new Error(String(body.error ?? `Request failed (HTTP ${res.status})`)) as Error & { status?: number; payload?: Record<string, unknown> };
    err.status = res.status;
    err.payload = body;
    throw err;
  }
  return body as T;
}

export async function requestLoginOtp(phone: string, purpose: "login" | "register" = "login"): Promise<OtpRequestResult> {
  try {
    const data = await apiFetch<{
      phone: string;
      sandbox: boolean;
      devCode?: string;
      message: string;
      expiresAt: string;
    }>("/api/auth/request-otp", {
      method: "POST",
      body: JSON.stringify({ phone: normalizePhone(phone) || phone, purpose }),
    });
    return {
      ok: true,
      phone: data.phone,
      sandbox: data.sandbox,
      devCode: data.devCode,
      message: data.message,
      expiresAt: data.expiresAt,
      error: null,
    };
  } catch (e) {
    return { ok: false, phone, sandbox: false, message: "", error: e instanceof Error ? e.message : "Could not send verification code." };
  }
}

export async function verifyLoginOtp(phone: string, code: string): Promise<AuthResult> {
  try {
    const data = await apiFetch<{
      session: { token: string; expiresAt: string };
      user: UserRow;
      score: TrustScoreRow | null;
    }>("/api/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify({ phone, code }),
    });
    const session = sessionFromUser(data.user, data.session.token, data.session.expiresAt);
    writeSession(session);
    return { session, user: data.user, score: data.score, error: null };
  } catch (e) {
    return { session: null, error: e instanceof Error ? e.message : "Verification failed." };
  }
}

/** Creates the account in Supabase (pending identity verification if no NIDA API) and issues an OTP. Never logs in before OTP. */
export async function registerAccount(input: RegisterInput): Promise<RegisterOtpResult> {
  try {
    const data = await apiFetch<{
      phone: string;
      sandbox: boolean;
      devCode?: string;
      message: string;
    }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        full_name: input.full_name.trim(),
        phone: normalizePhone(input.phone),
        national_id: normalizeNationalId(input.national_id),
        tin_number: input.tin_number ? normalizeNationalId(input.tin_number) : undefined,
        email: input.email?.trim() || undefined,
        role: input.role,
        consent: input.consent,
      }),
    });
    return {
      needsOtp: true,
      phone: data.phone,
      sandbox: data.sandbox,
      devCode: data.devCode,
      message: data.message,
      error: null,
    };
  } catch (e) {
    return { needsOtp: false, phone: input.phone, sandbox: false, message: "", error: e instanceof Error ? e.message : "Registration failed." };
  }
}
