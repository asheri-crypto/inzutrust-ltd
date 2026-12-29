import { executiveRole, type UserRow } from "@/lib/data";
import { hashSecret, randomUuid, timingSafeEqual } from "@/lib/server/config";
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
