import { NextResponse } from "next/server";
import { isPaymentVerified, paymentMethodLabel, tierLabel, type BankIntegrityCheckRow, type LeaseRow, type PassportCheckRow, type PaymentRow, type PropertyRow, type TenantInvitationRow, type TrustScoreRow, type UnitRow, type UserRow } from "@/lib/data";
import { getServerSupabase } from "@/lib/server/config";
import { findDoc, type StoreDoc } from "@/lib/server/store";
import type { PaymentMetaData } from "@/lib/server/payments";
import { verdictLabel } from "@/lib/server/checks";

export const dynamic = "force-dynamic";

async function usersMap(ids: (string | null | undefined)[]): Promise<Map<string, UserRow>> {
  const clean = Array.from(new Set(ids.filter((x): x is string => Boolean(x))));
  const map = new Map<string, UserRow>();
  if (!clean.length) return map;
  const { data } = await getServerSupabase().from("users").select("*").in("id", clean);
  for (const u of data ?? []) map.set(String(u.id), u as UserRow);
  return map;
}

export async function GET(_req: Request, context: { params: Promise<{ code: string }> }) {
  const { code: rawParam } = await context.params;
  const code = decodeURIComponent(rawParam ?? "").trim();
  if (!code) return NextResponse.json({ found: false, error: "Enter a verification code." }, { status: 400 });
  const upper = code.toUpperCase();
  const db = getServerSupabase();

  try {
    // 1. Rent receipt INZ-XXXXXX
    if (upper.startsWith("INZ-")) {
      const { data } = await db.from("payments").select("*").eq("receipt_code", upper).limit(5);
      const payment = (data?.find((p) => String(p.receipt_code).toUpperCase() === upper) ?? data?.[0]) as PaymentRow | undefined;
      if (!payment) return NextResponse.json({ found: false, error: `No payment receipt found for ${upper}.` }, { status: 404 });

      const [{ data: leaseData }, metaDoc] = await Promise.all([
        db.from("leases").select("*").eq("id", payment.lease_id).maybeSingle(),
        findDoc<PaymentMetaData>("payment", payment.id),
      ]);
      const lease = (leaseData as LeaseRow | null) ?? null;
      const users = await usersMap([payment.tenant_id, lease?.owner_id]);
      const tenant = users.get(payment.tenant_id) ?? null;
      const owner = lease ? users.get(lease.owner_id) ?? null : null;

      const verified = isPaymentVerified(payment);
      const metaState = metaDoc?.status;
      const lifecycleStatus: "verified" | "pending" | "rejected" =
        verified || metaState === "verified" ? "verified" : metaState === "rejected" || metaState === "failed" ? "rejected" : "pending";

      const rentRw = Number(payment.rent_amount_paid_rwf ?? (lease ? lease.monthly_rent_rwf + lease.service_charge_rwf : 0)) || 0;
      const feeRw = Number(payment.platform_fee_rwf) || 0;
      const totalRw = Number(payment.total_paid_rwf ?? rentRw + feeRw) || rentRw + feeRw;
      const refToShow = lifecycleStatus === "verified" ? payment.transaction_ref : null;

      return NextResponse.json({
        found: true,
        kind: "receipt",
        code: payment.receipt_code,
        status: lifecycleStatus,
        verified: lifecycleStatus === "verified",
        headline:
          lifecycleStatus === "verified"
            ? "PAYMENT VERIFIED"
            : lifecycleStatus === "rejected"
              ? "PAYMENT NOT CONFIRMED"
              : "PENDING LANDLORD CONFIRMATION",
        explanation:
          lifecycleStatus === "verified"
            ? "This rent payment has been verified on INZUTRUST and counted toward the tenant's Trust Score."
            : lifecycleStatus === "rejected"
              ? `This payment request could not be verified. ${metaDoc?.data.state_note ?? ""}`
              : "A payment request has been submitted, but funds have not yet been confirmed. This is NOT yet a verified rent receipt.",
        amount_rwf: rentRw,
        platform_fee_rwf: feeRw,
        total_rwf: totalRw,
        currency: "RWF",
        payment_method: paymentMethodLabel(payment.payment_method),
        billing_month: payment.billing_month,
        due_date: payment.due_date,
        paid_at: lifecycleStatus === "verified" ? payment.paid_at : null,
        submitted_at: payment.created_at,
        days_late: payment.days_late,
        transaction_ref: refToShow,
        receipt_code: payment.receipt_code,
        tenant_name: tenant?.full_name ?? "Tenant",
        owner_name: owner?.full_name ?? "Landlord",
        lease_ref: lease?.lease_ref ?? "",
        lease: lease,
        tenant: tenant ? { ...tenant, national_id: "", phone: "" } : null,
        owner: owner ? { ...owner, national_id: "", phone: "" } : null,
        payment,
      });
    }

    // 2. Digital lease LS-XXXXXX (or legacy LS-<id8>)
    if (upper.startsWith("LS-")) {
      let lease: LeaseRow | null = null;
      const { data: byRef } = await db.from("leases").select("*").eq("lease_ref", code).limit(5);
      if (byRef?.length) lease = byRef[0] as LeaseRow;
      if (!lease) {
        const { data: byUpperRef } = await db.from("leases").select("*").eq("lease_ref", upper).limit(5);
        if (byUpperRef?.length) lease = byUpperRef[0] as LeaseRow;
      }
      if (!lease && upper.startsWith("LS-") && !upper.startsWith("LS-0") && upper.slice(3).length === 8) {
        const suffix = upper.slice(3).toLowerCase();
        const { data: allLeases } = await db.from("leases").select("*").limit(2000);
        lease = ((allLeases ?? []) as LeaseRow[]).find((l) => l.id.replace(/-/g, "").startsWith(suffix)) ?? null;
      }
      if (!lease) return NextResponse.json({ found: false, error: `No lease agreement found for ${upper}.` }, { status: 404 });

      const unitRes = lease.unit_id ? await db.from("units").select("*").eq("id", lease.unit_id).maybeSingle() : { data: null };
      const unit = (unitRes.data as UnitRow | null) ?? null;
      const propRes = unit ? await db.from("properties").select("*").eq("id", unit.property_id).maybeSingle() : { data: null };
      const property = (propRes.data as PropertyRow | null) ?? null;
      const users = await usersMap([lease.tenant_id, lease.owner_id]);
      const tenant = users.get(lease.tenant_id) ?? null;
      const owner = users.get(lease.owner_id) ?? null;

      return NextResponse.json({
        found: true,
        kind: "lease",
        code: lease.lease_ref,
        status: lease.status,
        verified: Boolean(lease.tenant_signed_at && lease.owner_signed_at) && lease.status === "active",
        headline: `LEASE ${String(lease.status).toUpperCase()}`,
        lease_ref: lease.lease_ref,
        business_name: lease.business_name,
        monthly_rent_rwf: lease.monthly_rent_rwf,
        service_charge_rwf: lease.service_charge_rwf,
        deposit_rwf: lease.deposit_rwf,
        due_day_of_month: lease.due_day_of_month,
        grace_period_days: lease.grace_period_days,
        advance_months: lease.advance_months,
        start_date: lease.start_date,
        end_date: lease.end_date,
        tenant_signed_at: lease.tenant_signed_at,
        owner_signed_at: lease.owner_signed_at,
        created_at: lease.created_at,
        tenant_name: tenant?.full_name ?? "Tenant",
        owner_name: owner?.full_name ?? "Landlord",
        unit_number: unit?.unit_number ?? "-",
        unit_type: unit?.unit_type ?? "",
        building_name: property?.building_name ?? lease.business_name ?? "",
        district: property?.district ?? "",
        sector: property?.sector ?? "",
      });
    }

    // 3. Screening report PSP-XXXXXXXX
    if (upper.startsWith("PSP-")) {
      let doc: StoreDoc<Record<string, unknown>> | null = await findDoc("document", code);
      if (!doc) doc = await findDoc("document", upper);
      let check: PassportCheckRow | null = null;
      if (doc && doc.data.kind === "screening" && doc.data.check_id) {
        const { data } = await db.from("passport_checks").select("*").eq("id", String(doc.data.check_id)).maybeSingle();
        check = (data as PassportCheckRow | null) ?? null;
      }
      if (!check) {
        const suffix = upper.slice(4);
        const { data: rows } = await db.from("passport_checks").select("*").limit(2000);
        check = ((rows ?? []) as PassportCheckRow[]).find((c) => c.id.replace(/-/g, "").slice(0, 8).toUpperCase() === suffix) ?? null;
      }
      if (!check && !doc) return NextResponse.json({ found: false, error: `No screening report found for ${upper}.` }, { status: 404 });

      const users = await usersMap([check?.tenant_id, check?.requester_owner_id]);
      const t = check ? users.get(check.tenant_id) ?? null : null;
      const d = doc?.data ?? {};
      const scoreVal = Number(d.score ?? 70);
      const tier = String(d.tier ?? check?.verdict_tier ?? "bronze");

      return NextResponse.json({
        found: true,
        kind: "screening",
        code: doc?.ref ?? (check ? `PSP-${check.id.slice(0, 8).toUpperCase()}` : upper),
        status: "issued",
        verified: true,
        headline: "TENANT SCREENING REPORT",
        tenant_name: String(d.tenant_name ?? t?.full_name ?? "Tenant"),
        national_id_masked: String(d.national_id_masked ?? "Protected"),
        score: scoreVal,
        tier,
        tier_label: tierLabel(tier),
        on_time_count: Number(d.on_time_count ?? 0),
        late_count: Number(d.late_count ?? 0),
        verified_count: Number(d.verified_count ?? 0),
        fee_rwf: Number(d.fee_rwf ?? check?.screening_fee_rwf ?? 1000),
        requester_name: String(d.requester_name ?? "Authorized Landlord"),
        consent_ref: String(d.consent_ref ?? ""),
        created_at: doc?.created_at ?? check?.created_at,
      });
    }

    // 4. Bank integrity certificate BIC-XXXXXXXX
    if (upper.startsWith("BIC-")) {
      const { data: byRef } = await db.from("bank_integrity_checks").select("*").eq("verification_ref", code).limit(2);
      let check = (byRef?.[0] as BankIntegrityCheckRow | undefined) ?? null;
      if (!check) {
        const { data: byRefUpper } = await db.from("bank_integrity_checks").select("*").eq("verification_ref", upper).limit(2);
        check = (byRefUpper?.[0] as BankIntegrityCheckRow | undefined) ?? null;
      }
      const doc = await findDoc("document", code) ?? (await findDoc("document", upper));
      if (!check && doc?.data.check_id) {
        const { data } = await db.from("bank_integrity_checks").select("*").eq("id", String(doc.data.check_id)).maybeSingle();
        check = (data as BankIntegrityCheckRow | null) ?? null;
      }
      if (!check) {
        const suffix = upper.slice(4);
        const { data: rows } = await db.from("bank_integrity_checks").select("*").limit(2000);
        check = ((rows ?? []) as BankIntegrityCheckRow[]).find((c) => c.id.replace(/-/g, "").slice(0, 8).toUpperCase() === suffix) ?? null;
      }
      if (!check) return NextResponse.json({ found: false, error: `No bank integrity certificate found for ${upper}.` }, { status: 404 });

      let institutionName = String(doc?.data.institution_name ?? "");
      if (!institutionName && check.institution_id) {
        const { data: inst } = await db.from("financial_institutions").select("institution_name").eq("id", check.institution_id).maybeSingle();
        institutionName = String(inst?.institution_name ?? "");
      }
      const users = await usersMap([check.tenant_id]);
      const t = users.get(check.tenant_id) ?? null;
      const d = doc?.data ?? {};
      const verdict = check.integrity_verdict ?? "moderate_reliability";

      return NextResponse.json({
        found: true,
        kind: "bank",
        code: check.verification_ref || doc?.ref || `BIC-${check.id.slice(0, 8).toUpperCase()}`,
        status: "issued",
        verified: true,
        headline: "BANK LOAN INTEGRITY CERTIFICATE",
        integrity_score: check.integrity_score,
        integrity_verdict: verdict,
        verdict_label: verdictLabel(verdict),
        institution_name: institutionName || "Financial Institution",
        institution_type: String(d.institution_type ?? ""),
        tenant_name: String(d.tenant_name ?? t?.full_name ?? "Tenant"),
        national_id_masked: String(d.national_id_masked ?? "Protected"),
        verified_monthly_rent_rwf: check.verified_monthly_rent_rwf ?? 0,
        loan_amount_requested_rwf: check.loan_amount_requested_rwf ?? 0,
        consecutive_on_time_months: check.consecutive_on_time_months ?? 0,
        fee_rwf: Number(d.fee_rwf ?? 3000),
        created_at: check.created_at,
      });
    }

    // 5. Fee statement FEE-XXXXXX
    if (upper.startsWith("FEE-")) {
      const doc = (await findDoc("fee", code)) ?? (await findDoc("fee", upper));
      if (!doc) return NextResponse.json({ found: false, error: `No fee statement found for ${upper}.` }, { status: 404 });
      return NextResponse.json({
        found: true,
        kind: "fee",
        code: doc.ref,
        status: "issued",
        verified: true,
        headline: "ITEMIZED PLATFORM FEE STATEMENT",
        scope: String(doc.data.scope ?? "Platform fee statement"),
        issued_to: String(doc.data.issued_to ?? "INZUTRUST account holder"),
        items: Array.isArray(doc.data.items) ? doc.data.items : [],
        total_rwf: Number(doc.data.total_rwf ?? 0),
        created_at: doc.created_at,
      });
    }

    // 6. Rental report RPT-... or any custom document code
    const doc = (await findDoc("document", code)) ?? (await findDoc("document", upper));
    if (doc) {
      return NextResponse.json({
        found: true,
        kind: "report",
        code: doc.ref,
        status: doc.status || "issued",
        verified: true,
        headline: "VERIFIED RENTAL REPORT SNAPSHOT",
        scope: String(doc.data.scope ?? doc.data.scopeLabel ?? "RRA / Bank Rental Report"),
        issued_to: String(doc.data.issued_to ?? doc.data.issued_by_name ?? "Account holder"),
        items: Array.isArray(doc.data.items) ? doc.data.items : [],
        total_rwf: Number(doc.data.total_rwf ?? 0),
        summary: String(doc.data.summary ?? ""),
        created_at: doc.created_at,
      });
    }

    // 7. 6-digit numeric passport / trust code (sanitized public passport)
    if (/^\d{6}$/.test(code)) {
      const { data: scoreRows } = await db.from("trust_scores").select("*").eq("passport_code", code).limit(2);
      const score = (scoreRows?.[0] as TrustScoreRow | undefined) ?? null;
      if (!score) return NextResponse.json({ found: false, error: `No Trust Passport found for code ${code}.` }, { status: 404 });

      const { data: uData } = await db.from("users").select("*").eq("id", score.user_id).maybeSingle();
      const u = (uData as UserRow | null) ?? null;
      const { data: payRows } = await db.from("payments").select("status, days_late, paid_at, billing_month").eq("tenant_id", score.user_id);
      const pays = payRows ?? [];
      const verifiedPays = pays.filter((p) => isPaymentVerified(p as { status: string }));
      const onTime = verifiedPays.filter((p) => (p.days_late ?? 0) === 0).length;

      return NextResponse.json({
        found: true,
        kind: "passport",
        code: score.passport_code,
        status: "active",
        verified: u?.kyc_status === "verified",
        headline: "INZUTRUST TRUST PASSPORT",
        full_name: u?.full_name ?? "Verified User",
        kyc_status: u?.kyc_status ?? "pending",
        owner_role: Boolean(u?.owner_invite_code),
        score: score.total_score,
        tier: score.tier,
        tier_label: tierLabel(score.tier, Boolean(u?.owner_invite_code)),
        passport_code: score.passport_code,
        verified_payment_months: verifiedPays.length,
        on_time_months: onTime,
        updated_at: score.updated_at,
      });
    }

    // 8. Owner invitation code (OWN-RW-...) -> active public invites summary
    if (upper.startsWith("OWN-RW")) {
      const { data: invites } = await db
        .from("tenant_invitations")
        .select("id, invite_token, status, monthly_rent_rwf, unit_id, created_at")
        .eq("owner_invite_code", code)
        .eq("status", "pending_tenant")
        .limit(10);
      return NextResponse.json({
        found: true,
        kind: "invitation",
        code,
        verified: true,
        headline: "OWNER INVITATION CODE",
        open_invitations: (invites as Pick<TenantInvitationRow, "invite_token">[] | null)?.length ?? 0,
      });
    }

    return NextResponse.json({ found: false, error: `Unrecognized verification code "${code}".` }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ found: false, error: e instanceof Error ? e.message : "Verification lookup failed." }, { status: 500 });
  }
}
