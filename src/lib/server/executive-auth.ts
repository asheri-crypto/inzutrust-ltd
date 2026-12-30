import { executiveRole, type UserRow } from "@/lib/data";
import { getServerSupabase, hashSecret, randomUuid, timingSafeEqual } from "@/lib/server/config";
import { findDoc, insertDoc, updateDoc } from "@/lib/server/store";
import { findUserByPhone } from "@/lib/server/users";

/**
 * Private executive credentials for the Managing Director only.
 * The passphrase is never stored in source control: its salted HMAC hash lives in
 * Supabase (`account_credentials` or the `SYS:cred:` envelope fallback), seeded
 * once from the gitignored BOSS_LOGIN_PASSPHRASE environment variable.
 */
export const BOSS_USER_ID = "77777777-7777-7777-7777-777777777777";
export const BOSS_PHONE = "+250788000001";
export const BOSS_LOGIN_ID = "INZ-BOSS-001";
const BOSS_CREDENTIAL_REF = `EXEC:${BOSS_LOGIN_ID}`;

export const THE_ADMIN_USER_ID = "44444444-4444-4444-4444-444444444444";
export const THE_ADMIN_USERNAME = "The-admin";
export const THE_ADMIN_PHONE = "+250788000003";
const THE_ADMIN_CREDENTIAL_REF = "EXEC:THE-ADMIN";

export interface BossCredentialData extends Record<string, unknown> {
  login_id: string;
  display_name: string;
  passphrase_hash: string;
  salt: string;
  role: "super_admin";
  phone: string;
  created_at: string;
}

async function getBossCredential() {
  const existing = await findDoc<BossCredentialData>("credential", BOSS_CREDENTIAL_REF);
  if (existing) return existing;

  const initial = (process.env.BOSS_LOGIN_PASSPHRASE ?? "").trim();
  if (initial.length < 12) return null;

  const salt = randomUuid();
  const { doc } = await insertDoc<BossCredentialData>({
    collection: "credential",
    userId: BOSS_USER_ID,
    ref: BOSS_CREDENTIAL_REF,
    status: "active",
    data: {
      login_id: BOSS_LOGIN_ID,
      display_name: "CEO / Managing Director (Boss)",
      passphrase_hash: hashSecret(initial, salt),
      salt,
      role: "super_admin",
      phone: BOSS_PHONE,
      created_at: new Date().toISOString(),
    },
  });
  return doc;
}

export async function verifyBossPassphrase(
  loginId: string,
  passphrase: string,
): Promise<{ user: UserRow; credentialId: string } | null> {
  const expected = BOSS_LOGIN_ID;
  if (!timingSafeEqual(loginId.trim().toUpperCase(), expected)) return null;
  if (!passphrase || passphrase.length < 8) return null;

  const credential = await getBossCredential();
  if (!credential || credential.status !== "active") return null;
  const data = credential.data;
  if (!timingSafeEqual(hashSecret(passphrase, data.salt), data.passphrase_hash)) return null;

  const user = await findUserByPhone(BOSS_PHONE);
  if (!user || user.id !== BOSS_USER_ID || executiveRole(user) !== "super_admin") return null;
  return { user, credentialId: credential.id };
}

export async function rotateBossPassphrase(
  currentPassphrase: string,
  newPassphrase: string,
): Promise<{ ok: boolean; error: string | null }> {
  if (newPassphrase.length < 12) {
    return { ok: false, error: "Your new passphrase must be at least 12 characters." };
  }
  const verified = await verifyBossPassphrase(BOSS_LOGIN_ID, currentPassphrase);
  if (!verified) return { ok: false, error: "Current executive ID or passphrase is incorrect." };

  const salt = randomUuid();
  const { error } = await updateDoc<BossCredentialData>("credential", verified.credentialId, {
    data: { passphrase_hash: hashSecret(newPassphrase, salt), salt },
  });
  return error ? { ok: false, error } : { ok: true, error: null };
}

/** Ensures the dedicated The-admin super_admin user exists in live Supabase (idempotent). */
export async function ensureTheAdminUser(): Promise<UserRow> {
  const db = getServerSupabase();
  const { data } = await db.from("users").select("*").eq("id", THE_ADMIN_USER_ID).maybeSingle();
  if (data) return data as UserRow;

  const { data: inserted, error } = await db
    .from("users")
    .insert({
      id: THE_ADMIN_USER_ID,
      full_name: THE_ADMIN_USERNAME,
      phone: THE_ADMIN_PHONE,
      national_id: "1197580000000033",
      role_default: "super_admin",
      kyc_status: "verified",
      consent_accepted_at: new Date().toISOString(),
      preferred_lang: "kiny",
    })
    .select("*")
    .maybeSingle();
  if (error || !inserted) {
    // Concurrent first logins may race on the fixed UUID; re-read once before failing.
    const { data: raced } = await db.from("users").select("*").eq("id", THE_ADMIN_USER_ID).maybeSingle();
    if (raced) return raced as UserRow;
    throw new Error(error?.message ?? "Could not initialize the admin account.");
  }
  return inserted as UserRow;
}

async function getTheAdminCredential() {
  const existing = await findDoc<BossCredentialData>("credential", THE_ADMIN_CREDENTIAL_REF);
  if (existing) return existing;

  const initial = (process.env.ADMIN_LOGIN_PASSWORD ?? "").trim();
  if (initial.length < 8) return null;

  const salt = randomUuid();
  const { doc } = await insertDoc<BossCredentialData>({
    collection: "credential",
    userId: THE_ADMIN_USER_ID,
    ref: THE_ADMIN_CREDENTIAL_REF,
    status: "active",
    data: {
      login_id: THE_ADMIN_USERNAME,
      display_name: "The-admin · Executive Administrator",
      passphrase_hash: hashSecret(initial, salt),
      salt,
      role: "super_admin",
      phone: THE_ADMIN_PHONE,
      created_at: new Date().toISOString(),
    },
  });
  return doc;
}

/** Verifies The-admin's username + password; no OTP, persistent executive session. */
export async function verifyTheAdminPassword(
  username: string,
  password: string,
): Promise<{ user: UserRow; credentialId: string } | null> {
  if (!timingSafeEqual(username.trim().toLowerCase(), THE_ADMIN_USERNAME.toLowerCase())) return null;
  if (!password || password.length < 6) return null;

  const credential = await getTheAdminCredential();
  if (!credential || credential.status !== "active") return null;
  if (!timingSafeEqual(hashSecret(password, credential.data.salt), credential.data.passphrase_hash)) return null;

  const user = await ensureTheAdminUser();
  if (user.id !== THE_ADMIN_USER_ID || executiveRole(user) !== "super_admin") return null;
  return { user, credentialId: credential.id };
}

export async function rotateTheAdminPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: boolean; error: string | null }> {
  if (newPassword.length < 8) {
    return { ok: false, error: "The new password must be at least 8 characters." };
  }
  const verified = await verifyTheAdminPassword(THE_ADMIN_USERNAME, currentPassword);
  if (!verified) return { ok: false, error: "Current username or password is incorrect." };

  const salt = randomUuid();
  const { error } = await updateDoc<BossCredentialData>("credential", verified.credentialId, {
    data: { passphrase_hash: hashSecret(newPassword, salt), salt },
  });
  return error ? { ok: false, error } : { ok: true, error: null };
}
