import type { TrustScoreRow } from "@/lib/data";
import { getServerSupabase, hashSecret, randomNumericCode, randomUuid } from "@/lib/server/config";
import { insertDoc, listDocs, updateDoc } from "@/lib/server/store";

export interface ConsentGrantData {
  label: string;
  code_hash: string;
  salt: string;
  expires_at: string;
  revoked: boolean;
  uses: number;
  max_uses: number;
  created_by_user_id: string;
}

export interface ResolvedConsent {
  tenantId: string;
  source: "expiring_grant" | "passport_code";
  consentRef: string;
  grantId?: string;
}

export async function createConsentGrant(input: {
  tenantId: string;
  label: string;
  ttlMinutes?: number;
  maxUses?: number;
}): Promise<{ code: string; expiresAt: string; id: string }> {
  const ttl = Math.min(24 * 60, Math.max(5, input.ttlMinutes ?? 60));
  const db = getServerSupabase();
  let code = randomNumericCode(6);
  for (let i = 0; i < 15; i += 1) {
    const { data } = await db.from("trust_scores").select("user_id").eq("passport_code", code).limit(1);
    if (!data || data.length === 0) break;
    code = randomNumericCode(6);
  }
  const salt = randomUuid();
  const expiresAt = new Date(Date.now() + ttl * 60_000).toISOString();
  const ref = `CON-${Date.now().toString(36).toUpperCase()}`;
  const { doc } = await insertDoc({
    collection: "consent",
    userId: input.tenantId,
    ref,
    status: "active",
    data: {
      label: input.label.trim() || "Verification partner",
      code_hash: hashSecret(code, salt),
      salt,
      expires_at: expiresAt,
      revoked: false,
      uses: 0,
      max_uses: input.maxUses ?? 5,
      created_by_user_id: input.tenantId,
    } satisfies ConsentGrantData,
  });
  return { code, expiresAt, id: doc?.id ?? ref };
}

/** Resolves an expiring 6-digit consent code or a tenant's master 6-digit passport code. */
export async function resolveConsentCode(rawCode: string): Promise<ResolvedConsent | null> {
  const code = rawCode.replace(/\D/g, "");
  if (code.length !== 6) return null;
  const db = getServerSupabase();

  // 1. Expiring consent grants first (hashed, revocable, use-limited)
  const { docs } = await listDocs<ConsentGrantData>("consent", {
    status: "active",
    limit: 500,
  });
  const now = Date.now();
  for (const doc of docs) {
    const d = doc.data;
    if (d.revoked || new Date(d.expires_at).getTime() < now || d.uses >= d.max_uses) continue;
    if (hashSecret(code, d.salt) === d.code_hash) {
      await updateDoc("consent", doc.id, {
        data: { uses: d.uses + 1 },
      });
      return { tenantId: doc.user_id, source: "expiring_grant", consentRef: doc.ref, grantId: doc.id };
    }
  }

  // 2. Master 6-digit passport code
  const { data: scoreRows } = await db.from("trust_scores").select("user_id, passport_code").eq("passport_code", code);
  if (scoreRows && scoreRows.length > 0) {
    const tenantId = scoreRows[0].user_id as string;
    return { tenantId, source: "passport_code", consentRef: `PSP-${code}` };
  }
  return null;
}

export async function revokeConsentGrant(tenantId: string, id: string) {
  const { docs } = await listDocs<ConsentGrantData>("consent", { userId: tenantId, limit: 200 });
  const target = docs.find((d) => d.id === id);
  if (!target) return { error: "Consent code not found." };
  await updateDoc("consent", target.id, { status: "revoked", data: { revoked: true } });
  return { error: null };
}

export async function listConsentGrants(tenantId: string) {
  const { docs } = await listDocs<ConsentGrantData>("consent", { userId: tenantId, limit: 50 });
  return docs.map((d) => ({
    id: d.id,
    ref: d.ref,
    label: d.data.label,
    expires_at: d.data.expires_at,
    revoked: d.data.revoked || d.status === "revoked",
    uses: d.data.uses,
    max_uses: d.data.max_uses,
    active: !d.data.revoked && d.status === "active" && new Date(d.data.expires_at).getTime() > Date.now() && d.data.uses < d.data.max_uses,
    created_at: d.created_at,
  }));
}

export async function rotatePassportCode(userId: string): Promise<string | null> {
  const db = getServerSupabase();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = randomNumericCode(6);
    const { data: existing } = await db.from("trust_scores").select("user_id").eq("passport_code", candidate).limit(1);
    if (existing && existing.length) continue;
    const { data } = await db
      .from("trust_scores")
      .update({ passport_code: candidate, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();
    if (data) return (data as TrustScoreRow).passport_code;
  }
  return null;
}
