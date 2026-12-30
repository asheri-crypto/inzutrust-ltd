import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

let serverClient: SupabaseClient | null = null;

/** Server-side Supabase client. Uses service role when configured, otherwise the project anon key. */
export function getServerSupabase(): SupabaseClient {
  if (!supabaseUrl || !(serviceRoleKey || supabaseAnonKey)) {
    throw new Error("Supabase is not configured on the server.");
  }
  if (!serverClient) {
    serverClient = createClient(supabaseUrl, serviceRoleKey || supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { "x-inzutrust-client": "server-api" } },
    });
  }
  return serverClient;
}

export function usingServiceRole(): boolean {
  return Boolean(serviceRoleKey);
}

let cachedPepper: string | null = null;

function secretKey(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (cachedPepper) return cachedPepper;
  // Never derive signing/pepper keys from the public anon key.
  // Use a random secret persisted locally with owner-only permissions (or per-process random secret if FS is read-only).
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("node:fs") as typeof import("node:fs");
    const filePath = `${process.cwd()}/.inzutrust-local-secret`;
    if (fs.existsSync(filePath)) {
      const existing = fs.readFileSync(filePath, "utf8").trim();
      if (existing.length >= 32) {
        cachedPepper = existing;
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(filePath, `${generated}\n`, { mode: 0o600 });
    cachedPepper = generated;
    return generated;
  } catch {
    cachedPepper = crypto.randomBytes(32).toString("hex");
    return cachedPepper;
  }
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function hmac(value: string): string {
  return crypto.createHmac("sha256", secretKey()).update(value).digest("base64url");
}

export function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashSecret(value: string, salt: string): string {
  return sha256(`${salt}:${value}:${secretKey()}`);
}

export interface SignedSessionPayload {
  userId: string;
  exp: number;
  /** Signed, downgrade-only viewing role used by quick role switching. */
  viewRole?: "tenant";
  /** Short-lived second-factor challenge issued after the private executive passphrase succeeds. */
  purpose?: "boss_login";
  /** Non-expiring executive admin session (ends only on explicit logout). */
  persistent?: true;
}

/** Issues a non-expiring HMAC session for The-admin; it remains valid until explicit logout. */
export function issuePersistentSessionToken(userId: string): { token: string; expiresAt: string } {
  const exp = 4102444800000; // 2100-01-01T00:00:00Z; persistent sessions bypass expiry checks.
  const body = Buffer.from(JSON.stringify({ userId, exp, persistent: true })).toString("base64url");
  const sig = hmac(body);
  return { token: `${body}.${sig}`, expiresAt: "2100-01-01T00:00:00.000Z" };
}

/** Short-lived (5 minute) HMAC challenge proving the private executive passphrase was verified. */
export function issueBossChallengeToken(userId: string): string {
  const exp = Date.now() + 5 * 60_000;
  const body = Buffer.from(JSON.stringify({ userId, exp, purpose: "boss_login" })).toString("base64url");
  return `${body}.${hmac(body)}`;
}

export function verifyBossChallengeToken(token: string): SignedSessionPayload | null {
  const payload = verifySessionToken(token);
  return payload?.purpose === "boss_login" ? payload : null;
}

/** Issues a tamper-proof HMAC-signed session token valid for 7 days. */
export function issueSessionToken(userId: string, days = 7, viewRole?: "tenant"): { token: string; expiresAt: string } {
  const exp = Date.now() + days * 86_400_000;
  const body = Buffer.from(JSON.stringify(viewRole === "tenant" ? { userId, exp, viewRole } : { userId, exp })).toString("base64url");
  const sig = hmac(body);
  return { token: `${body}.${sig}`, expiresAt: new Date(exp).toISOString() };
}

export function verifySessionToken(token: string): SignedSessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!timingSafeEqual(hmac(body), sig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SignedSessionPayload;
    if (!parsed.userId || typeof parsed.exp !== "number") return null;
    if (!parsed.persistent && parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function randomNumericCode(length: number): string {
  return String(crypto.randomInt(0, 10 ** length)).padStart(length, "0");
}

export function randomUuid(): string {
  return crypto.randomUUID();
}

export function momoConfig() {
  return {
    subscriptionKey: process.env.MOMO_SUBSCRIPTION_KEY ?? "",
    apiUser: process.env.MOMO_API_USER ?? "",
    apiKey: process.env.MOMO_API_KEY ?? "",
    baseUrl: (process.env.MOMO_BASE_URL ?? "https://sandbox.momodeveloper.mtn.com").replace(/\/$/, ""),
    targetEnv: process.env.MOMO_TARGET_ENV ?? "sandbox",
    currency: process.env.MOMO_CURRENCY ?? "RWF",
    partyIdType: process.env.MOMO_PARTY_ID_TYPE ?? "MSISDN",
    callbackUrl: process.env.MOMO_CALLBACK_URL ?? "",
    webhookSecret: process.env.MOMO_WEBHOOK_SECRET ?? "",
    collectionProvider: process.env.MOMO_PROVIDER ?? "MTN_MOMO",
  };
}

export function isMomoConfigured(): boolean {
  const c = momoConfig();
  return Boolean(c.subscriptionKey && c.apiUser && c.apiKey);
}
