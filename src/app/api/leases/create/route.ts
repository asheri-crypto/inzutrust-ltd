import { NextResponse } from "next/server";
import { formatRwf, type LeaseRow, type PropertyRow, type UnitRow, type UserRow } from "@/lib/data";
import { handleRouteError, HttpError, requireOwner, authenticateRequest } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { notifyUser } from "@/lib/server/notify";
import { findUserByPhone } from "@/lib/server/users";
import { upsertEscrowRecord } from "@/lib/server/escrow";
import { generateLeaseRef } from "@/lib/server/leases";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireOwner(auth);
    const owner = auth.user;
    const body = (await req.json()) as {
      unit_id?: string;
      tenant_id?: string;
      tenant_phone?: string;
      business_name?: string;
      monthly_rent_rwf?: number;
      service_charge_rwf?: number;
      deposit_rwf?: number;
      due_day_of_month?: number;
      grace_period_days?: number;
      advance_months?: number;
      start_date?: string;
      end_date?: string;
    };

    if (!body.unit_id) throw new HttpError(400, "Select a unit for this lease.");
    const db = getServerSupabase();
    const { data: unitData } = await db.from("units").select("*").eq("id", body.unit_id).maybeSingle();
    if (!unitData) throw new HttpError(404, "Unit not found.");
    const unit = unitData as UnitRow;
    const { data: propData } = await db.from("properties").select("*").eq("id", unit.property_id).maybeSingle();
    if (!propData || (propData as PropertyRow).owner_id !== owner.id) {
      throw new HttpError(403, "You can only create leases on units belonging to your own properties.");
    }
    const property = propData as PropertyRow;

    let tenant: UserRow | null = null;
    if (body.tenant_id) {
      const { data: tData } = await db.from("users").select("*").eq("id", body.tenant_id).maybeSingle();
      tenant = (tData as UserRow) ?? null;
    } else if (body.tenant_phone) {
      tenant = await findUserByPhone(body.tenant_phone);
    }
    if (!tenant) {
      throw new HttpError(404, "No registered tenant account found for that phone. Ask the tenant to register, or use the Invite Tenant form.");
    }

    const monthlyRent = Math.round(Number(body.monthly_rent_rwf ?? unit.monthly_rent_rwf));
    const serviceCharge = Math.round(Number(body.service_charge_rwf ?? unit.service_charge_rwf ?? 0));
    const deposit = Math.round(Number(body.deposit_rwf ?? monthlyRent));
    const dueDay = Math.round(Number(body.due_day_of_month ?? 5));
    const grace = Math.round(Number(body.grace_period_days ?? 3));
    const advance = Math.max(1, Math.round(Number(body.advance_months ?? 1)));

    if (!Number.isFinite(monthlyRent) || monthlyRent <= 0) throw new HttpError(400, "Monthly rent must be greater than zero.");
    if (!Number.isFinite(serviceCharge) || serviceCharge < 0) throw new HttpError(400, "Service charge cannot be negative.");
    if (!Number.isFinite(deposit) || deposit < 0) throw new HttpError(400, "Security deposit cannot be negative.");
    if (dueDay < 1 || dueDay > 28) throw new HttpError(400, "Rent due day must be between 1 and 28.");
    if (grace < 0 || grace > 15) throw new HttpError(400, "Grace period must be between 0 and 15 days.");

    const start = body.start_date || new Date().toISOString().slice(0, 10);
    const defaultEnd = new Date(`${start}T00:00:00Z`);
    defaultEnd.setUTCFullYear(defaultEnd.getUTCFullYear() + 1);
    const end = body.end_date || defaultEnd.toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end <= start) {
      throw new HttpError(400, "Lease end date must be a valid date after the start date.");
    }

    const { data: activeLeases } = await db
      .from("leases")
      .select("id, tenant_id, lease_ref")
      .eq("unit_id", unit.id)
      .eq("status", "active");
    if (activeLeases && activeLeases.length > 0) {
      const sameTenant = activeLeases.some((l) => l.tenant_id === tenant.id);
      throw new HttpError(
        409,
        sameTenant
          ? "This tenant already has an active lease on this unit."
          : "This unit already has an active lease with another tenant. Terminate the existing lease first.",
      );
    }

    const now = new Date().toISOString();
    const leaseRef = await generateLeaseRef();
    const { data: inserted, error } = await db
      .from("leases")
      .insert({
        lease_ref: leaseRef,
        owner_id: owner.id,
        tenant_id: tenant.id,
        unit_id: unit.id,
        business_name: (body.business_name ?? property.building_name ?? "").slice(0, 120),
        status: "active",
        monthly_rent_rwf: monthlyRent,
        service_charge_rwf: serviceCharge,
        deposit_rwf: deposit,
        due_day_of_month: dueDay,
        grace_period_days: grace,
        advance_months: advance,
        start_date: start,
        end_date: end,
        owner_signed_at: now,
        tenant_signed_at: null,
      })
      .select("*")
      .single();
    if (error || !inserted) throw new HttpError(500, error?.message ?? "Could not create lease.");

    await db.from("units").update({ status: "occupied" }).eq("id", unit.id);

    await upsertEscrowRecord({
      lease_id: (inserted as LeaseRow).id,
      owner_id: owner.id,
      tenant_id: tenant.id,
      deposit_rwf: deposit,
      status: "Held Active",
      note: "Deposit recorded on lease creation. Landlord signs; tenant signature pending.",
      actorLabel: `${owner.full_name} (Landlord)`,
    });

    await notifyUser({
      userId: tenant.id,
      title: "New lease agreement ready for signature",
      body: `${owner.full_name} created lease ${leaseRef} for ${property.building_name} unit ${unit.unit_number} at ${formatRwf(monthlyRent)}/month. Open Lease & Checklist to review and sign.`,
      title_key: "ui.notif.leaseCreated.title",
      body_key: "ui.notif.leaseCreated.body",
      vars: { name: owner.full_name, lease: leaseRef, property: property.building_name, unit: unit.unit_number, rent: formatRwf(monthlyRent) },
      type: "lease_created",
      href: "/checklist",
      sendSms: true,
      dedupeKey: `lease-created-${(inserted as LeaseRow).id}`,
    });

    return NextResponse.json({ lease: inserted as LeaseRow }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
