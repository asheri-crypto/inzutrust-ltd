import { NextResponse } from "next/server";
import { BANK_INTEGRITY_FEE_RWF, type BankIntegrityCheckRow } from "@/lib/data";
import { maskNationalId } from "@/lib/identity";
import { authenticateRequest, handleRouteError, HttpError, requireOwner } from "@/lib/server/auth";
import { getServerSupabase, randomNumericCode } from "@/lib/server/config";
import {
  RWANDA_FINANCIAL_INSTITUTIONS,
  authorizeConsentCheck,
  computeIntegrityScore,
  getTenantPaymentStats,
  verdictForIntegrity,
} from "@/lib/server/checks";
import { auditConsentAccess, notifyUser } from "@/lib/server/notify";
import { insertDoc } from "@/lib/server/store";
import { ensureTrustScore } from "@/lib/server/trust";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireOwner(auth);
    const body = (await req.json()) as {
      consentCode?: string;
      applicantPhone?: string;
      institutionId?: string;
      institutionName?: string;
      institutionType?: string;
      loanAmountRwf?: number;
    };
    const { tenant, consent } = await authorizeConsentCheck(auth, body, req);

    const db = getServerSupabase();
    let institutionId: string | null = null;
    let institutionName = (body.institutionName ?? "").trim();
    let institutionType = (body.institutionType ?? "").trim() || "Commercial Bank";

    if (body.institutionId) {
      const { data: inst } = await db.from("financial_institutions").select("*").eq("id", body.institutionId).maybeSingle();
      if (inst) {
        institutionId = String(inst.id);
        institutionName = String(inst.institution_name);
        institutionType = String(inst.institution_type ?? institutionType);
      }
    }
    if (!institutionName) throw new HttpError(400, "Select or enter a financial institution.");

    if (!institutionId) {
      const { data: matches } = await db.from("financial_institutions").select("id, institution_name").ilike("institution_name", institutionName).limit(5);
      if (matches?.length) institutionId = String(matches[0].id);
    }

    const knownType = RWANDA_FINANCIAL_INSTITUTIONS.find((b) => b.institution_name.toLowerCase() === institutionName.toLowerCase());
    if (knownType) institutionType = knownType.institution_type;

    const loanAmount = Math.max(0, Math.round(Number(body.loanAmountRwf) || 0));
    const stats = await getTenantPaymentStats(tenant.id);
    const currentTrust = stats.score?.total_score ?? (await ensureTrustScore(tenant.id))?.total_score ?? 70;
    const integrityScore = computeIntegrityScore({
      trustScore: currentTrust,
      verifiedCount: stats.verifiedCount,
      onTimeCount: stats.onTimeCount,
      lateCount: stats.lateCount,
    });
    const integrityVerdict = verdictForIntegrity(integrityScore);

    const suffix = randomNumericCode(8);
    const verificationRef = `BIC-${suffix}`;
    const verifiedMonthlyRent = stats.leases.length ? Math.max(...stats.leases.map((l) => l.monthly_rent_rwf || 0)) : 0;

    const { data: inserted, error } = await db
      .from("bank_integrity_checks")
      .insert({
        tenant_id: tenant.id,
        institution_id: institutionId,
        verification_ref: verificationRef,
        loan_amount_requested_rwf: loanAmount,
        verified_monthly_rent_rwf: verifiedMonthlyRent,
        consecutive_on_time_months: stats.consecutiveOnTimeMonths,
        integrity_score: integrityScore,
        integrity_verdict: integrityVerdict,
      })
      .select("*")
      .single();
    if (error || !inserted) throw new HttpError(500, error?.message ?? "Could not save bank integrity check.");
    const check = inserted as BankIntegrityCheckRow;

    await insertDoc({
      collection: "document",
      userId: auth.user.id,
      ref: verificationRef,
      status: "issued",
      data: {
        kind: "bank",
        check_id: check.id,
        requester_id: auth.user.id,
        requester_name: auth.user.full_name,
        tenant_id: tenant.id,
        tenant_name: tenant.full_name,
        national_id_masked: maskNationalId(tenant.national_id),
        institution_name: institutionName,
        institution_type: institutionType,
        integrity_score: integrityScore,
        integrity_verdict: integrityVerdict,
        verified_monthly_rent_rwf: verifiedMonthlyRent,
        loan_amount_requested_rwf: loanAmount,
        consecutive_on_time_months: stats.consecutiveOnTimeMonths,
        verified_count: stats.verifiedCount,
        fee_rwf: BANK_INTEGRITY_FEE_RWF,
        consent_ref: consent.consentRef,
      },
    });

    await auditConsentAccess({
      tenantId: tenant.id,
      actorLabel: `${auth.user.full_name} (for ${institutionName})`,
      scope: "bank_integrity",
      reference: verificationRef,
      consentRef: consent.consentRef,
    });

    await notifyUser({
      userId: tenant.id,
      title: "Bank integrity check authorized",
      body: `A rent-payment integrity check (${verificationRef}) was issued for ${institutionName} using your consent PIN.`,
      title_key: "ui.notif.bank.title",
      body_key: "ui.notif.bank.body",
      vars: { code: verificationRef, institution: institutionName },
      type: "consent_access",
      href: "/tenant/pay",
      dedupeKey: `bank-audit-${check.id}`,
    });

    return NextResponse.json({
      ref: verificationRef,
      check,
      institution: { id: institutionId, institution_name: institutionName, institution_type: institutionType },
      tenant: {
        id: tenant.id,
        full_name: tenant.full_name,
        phone: tenant.phone,
        national_id_masked: maskNationalId(tenant.national_id),
        kyc_status: tenant.kyc_status,
        tin_number: tenant.tin_number,
      },
      revealableNationalId: tenant.national_id,
      stats: {
        verified_count: stats.verifiedCount,
        on_time_count: stats.onTimeCount,
        late_count: stats.lateCount,
        consecutive_on_time_months: stats.consecutiveOnTimeMonths,
        verified_rent_total_rwf: stats.totalRentPaidRwf,
      },
      trust_score: currentTrust,
      fee_rwf: BANK_INTEGRITY_FEE_RWF,
    }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
