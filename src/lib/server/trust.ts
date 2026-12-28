import { isPaymentVerified, type TrustScoreRow } from "@/lib/data";
import { getServerSupabase, randomNumericCode } from "@/lib/server/config";
import { insertDoc } from "@/lib/server/store";

export const SCORE_MAX = 100;
export const SCORE_BASELINE = 70;

/** Live trust_scores CHECK constraint permits lowercase bronze | silver | gold. */
export function tierForScore(score: number): "bronze" | "silver" | "gold" {
  if (score >= 90) return "gold";
  if (score >= 80) return "silver";
  return "bronze";
}

/** Normalizes legacy 0–1000 scores into the canonical 0–100 scale. */
export function normalizeScoreValue(raw: number): number {
  const n = Number(raw) || SCORE_BASELINE;
  const scaled = n > 100 ? Math.round(n / 10) : n;
  return Math.max(0, Math.min(SCORE_MAX, Math.round(scaled)));
}

export interface ScorePaymentInput {
  status: string;
  days_late: number | null;
  grace_period_days?: number;
}

/**
 * Deterministic trust score out of 100 (baseline 70) derived strictly from verified rent payments.
 * - Verified rent paid on/before due date (days_late === 0): +5
 * - Verified rent paid inside grace period: +2
 * - Verified rent paid late past grace: -(10 + min(20, lateDaysPastGrace * 2))
 * Being screened by landlords/banks never inflates a tenant's score (prevents score farming).
 */
export function computeTrustScore(input: {
  payments: ScorePaymentInput[];
}): { score: number; breakdown: { label: string; delta: number }[]; onTimeMonths: number } {
  let total = SCORE_BASELINE;
  let onTimeMonths = 0;
  const breakdown: { label: string; delta: number }[] = [
    { label: "Identity & registration baseline", delta: SCORE_BASELINE },
  ];

  for (const p of input.payments) {
    if (!isPaymentVerified(p)) continue;
    const grace = Math.max(0, p.grace_period_days ?? 3);
    const daysLate = Math.max(0, p.days_late ?? 0);
    const pastGrace = Math.max(0, daysLate - grace);
    if (daysLate === 0) {
      total += 5;
      onTimeMonths += 1;
      breakdown.push({ label: "Verified rent paid on or before due date", delta: 5 });
    } else if (pastGrace === 0) {
      total += 2;
      breakdown.push({ label: "Verified rent paid within grace period", delta: 2 });
    } else {
      const penalty = -(10 + Math.min(20, pastGrace * 2));
      total += penalty;
      breakdown.push({ label: `Verified late rent payment (${pastGrace}d past grace)`, delta: penalty });
    }
  }

  const score = Math.max(0, Math.min(SCORE_MAX, total));
  return { score, breakdown, onTimeMonths };
}

async function generateUniquePassportCode(): Promise<string> {
  const db = getServerSupabase();
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = randomNumericCode(6);
    const { data } = await db.from("trust_scores").select("user_id").eq("passport_code", code).limit(1);
    if (!data || data.length === 0) return code;
  }
  return randomNumericCode(6);
}

/** Recomputes and persists a user's trust score and appends an audit event if it changed. */
export async function recomputeTrustScore(userId: string): Promise<TrustScoreRow | null> {
  const db = getServerSupabase();
  const [payRes, leaseRes, scoreRes] = await Promise.all([
    db.from("payments").select("*").eq("tenant_id", userId).order("paid_at", { ascending: false }),
    db.from("leases").select("id, grace_period_days").eq("tenant_id", userId),
    db.from("trust_scores").select("*").eq("user_id", userId).maybeSingle(),
  ]);

  const graceMap = new Map<string, number>(
    (leaseRes.data ?? []).map((l) => [l.id as string, (l.grace_period_days as number) ?? 3]),
  );
  const verifiedPayments: ScorePaymentInput[] = (payRes.data ?? [])
    .filter((p) => isPaymentVerified(p as { status: string }))
    .map((p) => ({
      status: p.status as string,
      days_late: (p.days_late as number | null) ?? 0,
      grace_period_days: graceMap.get(p.lease_id as string) ?? 3,
    }));

  const result = computeTrustScore({ payments: verifiedPayments });

  const existing = scoreRes.data as TrustScoreRow | null;
  const tier = tierForScore(result.score);
  const now = new Date().toISOString();

  if (!existing) {
    return ensureTrustScore(userId);
  }

  const oldScore = normalizeScoreValue(existing.total_score);
  const patch: Record<string, unknown> = {
    total_score: result.score,
    tier,
    consecutive_on_time_months: result.onTimeMonths,
    updated_at: now,
  };
  if (!/^\d{6}$/.test(String(existing.passport_code ?? ""))) {
    patch.passport_code = await generateUniquePassportCode();
  }

  const { data } = await db
    .from("trust_scores")
    .update(patch)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();

  if (oldScore !== result.score) {
    await insertDoc({
      collection: "score_event",
      userId,
      ref: `SCR-${userId.slice(0, 8)}-${Date.now()}`,
      status: "recorded",
      data: {
        previous_score: oldScore,
        new_score: result.score,
        delta: result.score - oldScore,
        reason: "Verified payment history recalculation",
        breakdown: result.breakdown,
      },
    });
  }

  return (data as TrustScoreRow | null) ?? existing;
}

export async function ensureTrustScore(userId: string): Promise<TrustScoreRow | null> {
  const db = getServerSupabase();
  const { data } = await db.from("trust_scores").select("*").eq("user_id", userId).maybeSingle();
  if (data) {
    const row = data as TrustScoreRow;
    const needsFix = !/^\d{6}$/.test(String(row.passport_code ?? "")) || Number(row.total_score) > SCORE_MAX;
    if (!needsFix) return row;
    const patch: Record<string, unknown> = {
      total_score: normalizeScoreValue(row.total_score),
      tier: tierForScore(normalizeScoreValue(row.total_score)),
      updated_at: new Date().toISOString(),
    };
    if (!/^\d{6}$/.test(String(row.passport_code ?? ""))) {
      patch.passport_code = await generateUniquePassportCode();
    }
    const { data: fixed } = await db
      .from("trust_scores")
      .update(patch)
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();
    return (fixed as TrustScoreRow | null) ?? row;
  }
  const passportCode = await generateUniquePassportCode();
  const row = {
    user_id: userId,
    total_score: SCORE_BASELINE,
    tier: tierForScore(SCORE_BASELINE),
    passport_code: passportCode,
    updated_at: new Date().toISOString(),
  };
  const { data: inserted } = await db.from("trust_scores").insert(row).select("*").maybeSingle();
  if (inserted) return inserted as TrustScoreRow;
  const { data: again } = await db.from("trust_scores").select("*").eq("user_id", userId).maybeSingle();
  return (again as TrustScoreRow | null) ?? row;
}
