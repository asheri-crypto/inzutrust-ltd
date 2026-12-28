import { isPaymentVerified, type LeaseRow, type PaymentRow, type TrustScoreRow, type UserRow } from "@/lib/data";
import { HttpError, type AuthContext } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { resolveConsentCode, type ResolvedConsent } from "@/lib/server/consent";
import { recomputeTrustScore } from "@/lib/server/trust";
import { findUserByPhone } from "@/lib/server/users";

export const RWANDA_FINANCIAL_INSTITUTIONS = [
  { institution_name: "Bank of Kigali", institution_type: "Commercial Bank" },
  { institution_name: "BPR Bank Rwanda", institution_type: "Commercial Bank" },
  { institution_name: "Equity Bank Rwanda", institution_type: "Commercial Bank" },
  { institution_name: "I&M Bank Rwanda", institution_type: "Commercial Bank" },
  { institution_name: "Ecobank Rwanda", institution_type: "Commercial Bank" },
  { institution_name: "Absa Bank Rwanda", institution_type: "Commercial Bank" },
  { institution_name: "Access Bank Rwanda", institution_type: "Commercial Bank" },
  { institution_name: "Guaranty Trust Bank Rwanda", institution_type: "Commercial Bank" },
  { institution_name: "Compagnie Générale de Banque (Cogebanque)", institution_type: "Commercial Bank" },
  { institution_name: "Development Bank of Rwanda (BRD)", institution_type: "Development Bank" },
  { institution_name: "Urwego Opportunity Bank", institution_type: "Microfinance Bank" },
  { institution_name: "Zigama CSS", institution_type: "Microfinance" },
];

export interface ConsentCheckGate {
  tenant: UserRow;
  consent: ResolvedConsent;
}

/** Enforces owner role + valid tenant consent PIN + phone binding (if supplied). */
export async function authorizeConsentCheck(
  auth: AuthContext,
  body: { consentCode?: string; applicantPhone?: string },
  req?: Request,
): Promise<ConsentCheckGate> {
  const { enforceFailureBudget, recordFailure, clearFailures, clientIp } = await import("@/lib/server/auth");
  const tenMin = 10 * 60_000;
  const userKey = `pin-fail:user:${auth.user.id}`;
  const ipKey = `pin-fail:ip:${req ? clientIp(req) : "unknown"}`;
  enforceFailureBudget(userKey, 15, tenMin);
  enforceFailureBudget(ipKey, 40, tenMin);

  const code = (body.consentCode ?? "").replace(/\D/g, "");
  if (code.length !== 6) {
    throw new HttpError(400, "Enter the tenant's 6-digit consent PIN or passport code before running a check.");
  }
  const consent = await resolveConsentCode(code);
  if (!consent) {
    recordFailure(userKey, tenMin);
    recordFailure(ipKey, tenMin);
    throw new HttpError(403, "Invalid, expired, or revoked consent code. Ask the tenant for a current 6-digit code.");
  }

  const db = getServerSupabase();
  const { data: tRow } = await db.from("users").select("*").eq("id", consent.tenantId).maybeSingle();
  const tenant = tRow as UserRow | null;
  if (!tenant) throw new HttpError(404, "Tenant account linked to this consent code was not found.");

  if (body.applicantPhone && body.applicantPhone.trim()) {
    const byPhone = await findUserByPhone(body.applicantPhone);
    if (!byPhone || byPhone.id !== tenant.id) {
      recordFailure(userKey, tenMin);
      recordFailure(ipKey, tenMin);
      throw new HttpError(403, "This consent code does not belong to the entered phone number. Verify the code with the applicant.");
    }
  }

  clearFailures(userKey);
  return { tenant, consent };
}

export async function getTenantPaymentStats(tenantId: string): Promise<{
  verifiedPayments: PaymentRow[];
  verifiedCount: number;
  onTimeCount: number;
  lateCount: number;
  lateWithinGraceCount: number;
  consecutiveOnTimeMonths: number;
  totalRentPaidRwf: number;
  leases: LeaseRow[];
  score: TrustScoreRow | null;
}> {
  const db = getServerSupabase();
  const [payRes, leaseRes, scoreRes] = await Promise.all([
    db.from("payments").select("*").eq("tenant_id", tenantId).order("paid_at", { ascending: false }),
    db.from("leases").select("*").eq("tenant_id", tenantId),
    db.from("trust_scores").select("*").eq("user_id", tenantId).maybeSingle(),
  ]);

  const leases = (leaseRes.data ?? []) as LeaseRow[];
  const graceByLease = new Map(leases.map((l) => [l.id, l.grace_period_days ?? 0]));
  const verifiedPayments = ((payRes.data ?? []) as PaymentRow[])
    .filter((p) => isPaymentVerified(p))
    .sort((a, b) => String(b.paid_at ?? b.created_at).localeCompare(String(a.paid_at ?? a.created_at)));

  let onTimeCount = 0;
  let lateWithinGraceCount = 0;
  let lateCount = 0;
  let totalRentPaidRwf = 0;
  for (const p of verifiedPayments) {
    const daysLate = Math.max(0, p.days_late ?? 0);
    const grace = graceByLease.get(p.lease_id) ?? 0;
    if (daysLate === 0) onTimeCount += 1;
    else if (daysLate <= grace) lateWithinGraceCount += 1;
    else lateCount += 1;
    totalRentPaidRwf += Number(p.rent_amount_paid_rwf ?? 0) || 0;
  }

  // Consecutive on-time months counting back from most recent verified payment.
  let consecutiveOnTimeMonths = 0;
  for (const p of verifiedPayments) {
    const daysLate = Math.max(0, p.days_late ?? 0);
    const grace = graceByLease.get(p.lease_id) ?? 0;
    if (daysLate <= grace) consecutiveOnTimeMonths += 1;
    else break;
  }

  return {
    verifiedPayments,
    verifiedCount: verifiedPayments.length,
    onTimeCount,
    lateCount,
    lateWithinGraceCount,
    consecutiveOnTimeMonths,
    totalRentPaidRwf,
    leases,
    score: (scoreRes.data as TrustScoreRow | null) ?? (await recomputeTrustScore(tenantId)),
  };
}

export function computeIntegrityScore(input: { trustScore: number; verifiedCount: number; onTimeCount: number; lateCount: number }): number {
  const settled = input.verifiedCount;
  const punctuality = settled > 0 ? Math.round(((input.onTimeCount + (settled - input.onTimeCount - input.lateCount) * 0.6) / settled) * 100) : 70;
  const raw = input.trustScore * 0.75 + punctuality * 0.25;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function verdictForIntegrity(score: number): "highly_reliable" | "moderate_reliability" | "high_default_risk" {
  if (score >= 80) return "highly_reliable";
  if (score >= 65) return "moderate_reliability";
  return "high_default_risk";
}

export function verdictLabel(verdict: string | null | undefined): string {
  if (verdict === "highly_reliable") return "Highly Reliable";
  if (verdict === "moderate_reliability") return "Moderate Reliability";
  if (verdict === "high_default_risk") return "High Default Risk";
  return "Moderate Reliability";
}
