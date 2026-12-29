import { NextResponse } from "next/server";
import { TENANT_SCREENING_FEE_RWF, tierLabel, type PassportCheckRow } from "@/lib/data";
import { maskNationalId } from "@/lib/identity";
import { authenticateRequest, handleRouteError, HttpError, requireOwner } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { authorizeConsentCheck, getTenantPaymentStats } from "@/lib/server/checks";
import { auditConsentAccess, notifyUser } from "@/lib/server/notify";
import { insertDoc } from "@/lib/server/store";
import { ensureTrustScore, tierForScore } from "@/lib/server/trust";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireOwner(auth);
    const body = (await req.json()) as { consentCode?: string; applicantPhone?: string };
    const { tenant, consent } = await authorizeConsentCheck(auth, body, req);

    const stats = await getTenantPaymentStats(tenant.id);
    const db = getServerSupabase();
    const currentScore = stats.score?.total_score ?? 70;

    const { data: inserted, error } = await db
      .from("passport_checks")
      .insert({
        tenant_id: tenant.id,
        requester_owner_id: auth.user.id,
        screening_fee_rwf: TENANT_SCREENING_FEE_RWF,
        verdict_tier: tierForScore(currentScore),
      })
      .select("*")
      .single();
    if (error || !inserted) throw new HttpError(500, error?.message ?? "Could not record screening check.");
    const check = inserted as PassportCheckRow;
    const ref = `PSP-${check.id.slice(0, 8).toUpperCase()}`;

    const freshScore = stats.score ?? (await ensureTrustScore(tenant.id));

    await insertDoc({
      collection: "document",
      userId: auth.user.id,
      ref,
      status: "issued",
      data: {
        kind: "screening",
        check_id: check.id,
        requester_id: auth.user.id,
        requester_name: auth.user.full_name,
        tenant_id: tenant.id,
        tenant_name: tenant.full_name,
        tenant_phone: tenant.phone,
        national_id_masked: maskNationalId(tenant.national_id),
        score: freshScore?.total_score ?? currentScore,
        tier: freshScore?.tier ?? tierForScore(currentScore),
        tier_label: tierLabel(freshScore?.tier ?? tierForScore(currentScore)),
        verified_count: stats.verifiedCount,
        on_time_count: stats.onTimeCount,
        late_count: stats.lateCount,
        consent_ref: consent.consentRef,
        fee_rwf: TENANT_SCREENING_FEE_RWF,
      },
    });

    await auditConsentAccess({
      tenantId: tenant.id,
      actorLabel: `${auth.user.full_name} (Landlord)`,
      scope: "screening",
      reference: ref,
      consentRef: consent.consentRef,
    });

    await notifyUser({
      userId: tenant.id,
      title: "Consent-authorized screening performed",
      body: `${auth.user.full_name} ran a tenant screening using your consent PIN ${consent.consentRef} (ref ${ref}).`,
      title_key: "ui.notif.screening.title",
      body_key: "ui.notif.screening.body",
      vars: { name: auth.user.full_name, consent: consent.consentRef, code: ref },
      type: "consent_access",
      href: "/tenant/pay",
      dedupeKey: `screening-audit-${check.id}`,
    });

    return NextResponse.json({
      ref,
      check,
      score: freshScore,
      stats: {
        verified_count: stats.verifiedCount,
        on_time_count: stats.onTimeCount,
        late_within_grace_count: stats.lateWithinGraceCount,
        late_count: stats.lateCount,
        consecutive_on_time_months: stats.consecutiveOnTimeMonths,
        verified_rent_total_rwf: stats.totalRentPaidRwf,
        lease_count: stats.leases.length,
      },
      tenant: {
        id: tenant.id,
        full_name: tenant.full_name,
        phone: tenant.phone,
        national_id_masked: maskNationalId(tenant.national_id),
        national_id_last4: tenant.national_id.slice(-4),
        kyc_status: tenant.kyc_status,
      },
      // Returned once to the consent-authorized requester; UI keeps it masked by default.
      revealableNationalId: tenant.national_id,
      consentRef: consent.consentRef,
      consentSource: consent.source,
    }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
