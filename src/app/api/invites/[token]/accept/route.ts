import { NextResponse } from "next/server";
import { phoneKey, type LeaseRow, type TenantInvitationRow } from "@/lib/data";
import { authenticateRequest, handleRouteError, HttpError, requireTenant } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { upsertEscrowRecord } from "@/lib/server/escrow";
import { notifyUser } from "@/lib/server/notify";
import { findDoc, updateDoc } from "@/lib/server/store";
import { generateLeaseRef } from "@/lib/server/leases";
import type { InviteTermsData } from "@/lib/server/leases";

export const dynamic = "force-dynamic";

export async function POST(req: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const auth = await authenticateRequest(req);
    requireTenant(auth);
    const { token } = await context.params;
    const db = getServerSupabase();

    const { data } = await db.from("tenant_invitations").select("*").eq("invite_token", token).maybeSingle();
    if (!data) throw new HttpError(404, "Invitation not found.");
    const invitation = data as TenantInvitationRow;

    if (phoneKey(invitation.tenant_phone) !== phoneKey(auth.user.phone)) {
      throw new HttpError(
        403,
        `This invitation was issued to ${invitation.tenant_phone}. You are logged in as ${auth.user.phone}. Log in with the invited phone number to accept.`,
      );
    }

    if (invitation.status === "confirmed") {
      const { data: existingLease } = await db
        .from("leases")
        .select("*")
        .eq("tenant_id", auth.user.id)
        .eq("unit_id", invitation.unit_id ?? "")
        .eq("status", "active")
        .maybeSingle();
      if (existingLease) {
        return NextResponse.json({ lease: existingLease as LeaseRow, alreadyAccepted: true });
      }
      throw new HttpError(409, "This invitation has already been accepted.");
    }
    if (invitation.status !== "pending_tenant") {
      throw new HttpError(400, "This invitation is no longer active.");
    }

    const termsDoc = await findDoc<InviteTermsData>("invite_terms", token);
    const terms = termsDoc?.data;

    if (invitation.unit_id) {
      const { data: unit } = await db.from("units").select("status").eq("id", invitation.unit_id).maybeSingle();
      const { data: activeOther } = await db
        .from("leases")
        .select("id")
        .eq("unit_id", invitation.unit_id)
        .eq("status", "active")
        .limit(1);
      if ((activeOther && activeOther.length > 0) || unit?.status === "occupied") {
        throw new HttpError(409, "This unit has already been leased to another tenant. Please contact the landlord.");
      }
    }

    const now = new Date().toISOString();
    const start = terms?.start_date || now.slice(0, 10);
    const endFallback = new Date(`${start}T00:00:00Z`);
    endFallback.setUTCFullYear(endFallback.getUTCFullYear() + 1);
    const end = terms?.end_date || endFallback.toISOString().slice(0, 10);
    const leaseRef = await generateLeaseRef();

    const { data: leaseData, error: leaseError } = await db
      .from("leases")
      .insert({
        lease_ref: leaseRef,
        owner_id: invitation.owner_id,
        tenant_id: auth.user.id,
        unit_id: invitation.unit_id,
        business_name: terms?.business_name || `Lease ${leaseRef}`,
        status: "active",
        monthly_rent_rwf: invitation.monthly_rent_rwf,
        service_charge_rwf: terms?.service_charge_rwf ?? 0,
        deposit_rwf: terms?.deposit_rwf ?? invitation.monthly_rent_rwf,
        due_day_of_month: terms?.due_day_of_month ?? 5,
        grace_period_days: terms?.grace_period_days ?? 3,
        advance_months: terms?.advance_months ?? 1,
        start_date: start,
        end_date: end,
        tenant_signed_at: now,
        owner_signed_at: now,
      })
      .select("*")
      .single();
    if (leaseError || !leaseData) throw new HttpError(500, leaseError?.message ?? "Could not create lease from invitation.");
    const lease = leaseData as LeaseRow;

    await db.from("tenant_invitations").update({ status: "confirmed" }).eq("id", invitation.id);
    if (invitation.unit_id) {
      await db.from("units").update({ status: "occupied" }).eq("id", invitation.unit_id);
    }
    if (termsDoc) await updateDoc("invite_terms", termsDoc.id, { status: "accepted" });

    await upsertEscrowRecord({
      lease_id: lease.id,
      owner_id: lease.owner_id,
      tenant_id: lease.tenant_id,
      deposit_rwf: lease.deposit_rwf,
      status: "Held Active",
      note: `Deposit of ${lease.deposit_rwf} RWF agreed in signed lease ${lease.lease_ref}.`,
      actorLabel: "Lease invitation accepted",
    });

    await notifyUser({
      userId: invitation.owner_id,
      title: "Tenant accepted lease invitation",
      body: `${auth.user.full_name} accepted and signed lease ${lease.lease_ref} (${lease.monthly_rent_rwf} RWF/month).`,
      title_key: "ui.notif.inviteAccepted.title",
      body_key: "ui.notif.inviteAccepted.body",
      vars: { name: auth.user.full_name, lease: lease.lease_ref, rent: String(lease.monthly_rent_rwf) },
      type: "lease_signed",
      href: "/checklist",
      sendSms: true,
      dedupeKey: `invite-accepted-${lease.id}`,
    });

    return NextResponse.json({ lease }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
