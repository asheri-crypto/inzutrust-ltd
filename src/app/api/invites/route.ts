import { NextResponse } from "next/server";
import { formatRwf, type PropertyRow, type TenantInvitationRow, type UnitRow } from "@/lib/data";
import { isValidRwandaPhone } from "@/lib/identity";
import { authenticateRequest, handleRouteError, HttpError, requireOwner } from "@/lib/server/auth";
import { canonicalPhoneCompact } from "@/lib/identity";
import { getServerSupabase, randomUuid } from "@/lib/server/config";
import { notifyUser } from "@/lib/server/notify";
import { insertDoc } from "@/lib/server/store";
import { findUserByPhone } from "@/lib/server/users";

export const dynamic = "force-dynamic";

import type { InviteTermsData } from "@/lib/server/leases";

export async function GET(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireOwner(auth);
    const db = getServerSupabase();
    const { data, error } = await db
      .from("tenant_invitations")
      .select("*")
      .eq("owner_id", auth.user.id)
      .eq("status", "pending_tenant")
      .not("unit_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new HttpError(500, error.message);
    const invitations = ((data ?? []) as TenantInvitationRow[]).filter(
      (i) => i.tenant_phone !== "+250000000000" && i.tenant_full_name !== "SYS-IGNORE" && Number(i.monthly_rent_rwf) > 0,
    );
    const unitIds = Array.from(new Set(invitations.map((i) => i.unit_id).filter(Boolean))) as string[];
    const { data: unitRows } = unitIds.length ? await db.from("units").select("*").in("id", unitIds) : { data: [] };
    const units = (unitRows ?? []) as UnitRow[];
    const unitMap = new Map(units.map((u) => [u.id, u]));
    const { docs } = await (await import("@/lib/server/store")).listDocs<InviteTermsData>("invite_terms", { limit: 1000 });
    const termsByToken = new Map(docs.map((d) => [d.ref, d.data]));

    return NextResponse.json({
      invitations: invitations.map((inv) => ({
        ...inv,
        unit_number: unitMap.get(inv.unit_id ?? "")?.unit_number ?? "",
        terms: termsByToken.get(inv.invite_token) ?? null,
      })),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireOwner(auth);
    const owner = auth.user;
    const body = (await req.json()) as {
      unit_id?: string;
      tenant_phone?: string;
      tenant_full_name?: string;
      tenant_national_id?: string;
      monthly_rent_rwf?: number;
      service_charge_rwf?: number;
      deposit_rwf?: number;
      due_day_of_month?: number;
      grace_period_days?: number;
      advance_months?: number;
      start_date?: string;
      end_date?: string;
      business_name?: string;
    };

    if (!body.unit_id) throw new HttpError(400, "Select the unit you are inviting a tenant to.");
    const phone = body.tenant_phone ?? "";
    if (!isValidRwandaPhone(phone)) throw new HttpError(400, "Enter a valid tenant phone number (+250 7XX XXX XXX).");
    const fullName = (body.tenant_full_name ?? "").trim();
    if (fullName.length < 3) throw new HttpError(400, "Enter the tenant's full legal name.");
    const nationalId = (body.tenant_national_id ?? "").replace(/\D/g, "");
    if (!/^\d{16}$/.test(nationalId)) throw new HttpError(400, "Tenant National ID must contain exactly 16 digits.");

    const db = getServerSupabase();
    const { data: unitData } = await db.from("units").select("*").eq("id", body.unit_id).maybeSingle();
    if (!unitData) throw new HttpError(404, "Unit not found.");
    const unit = unitData as UnitRow;
    const { data: propData } = await db.from("properties").select("*").eq("id", unit.property_id).maybeSingle();
    if (!propData || (propData as PropertyRow).owner_id !== owner.id) {
      throw new HttpError(403, "You can only invite tenants to units in your own properties.");
    }

    const rent = Math.round(Number(body.monthly_rent_rwf ?? unit.monthly_rent_rwf));
    if (!Number.isFinite(rent) || rent <= 0) throw new HttpError(400, "Monthly rent must be greater than zero.");
    const service = Math.round(Number(body.service_charge_rwf ?? unit.service_charge_rwf ?? 0));
    const deposit = Math.round(Number(body.deposit_rwf ?? rent));
    const dueDay = Math.round(Number(body.due_day_of_month ?? 5));
    const grace = Math.round(Number(body.grace_period_days ?? 3));
    const advance = Math.max(1, Math.round(Number(body.advance_months ?? 1)));
    if (dueDay < 1 || dueDay > 28) throw new HttpError(400, "Due day must be between 1 and 28.");
    if (grace < 0 || grace > 15) throw new HttpError(400, "Grace period must be between 0 and 15 days.");
    if (service < 0 || deposit < 0) throw new HttpError(400, "Service charge and deposit cannot be negative.");

    const start = body.start_date || new Date().toISOString().slice(0, 10);
    const endDefault = new Date(`${start}T00:00:00Z`);
    endDefault.setUTCFullYear(endDefault.getUTCFullYear() + 1);
    const end = body.end_date || endDefault.toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end <= start) {
      throw new HttpError(400, "Lease end date must be after the start date.");
    }

    // Prevent multiple open invites for the exact same phone on the same unit.
    const { data: openInvites } = await db
      .from("tenant_invitations")
      .select("id, invite_token, tenant_phone")
      .eq("unit_id", unit.id)
      .eq("status", "pending_tenant");
    const existingOpen = (openInvites ?? []).find((r) => String(r.tenant_phone).replace(/\D/g, "").endsWith(phone.replace(/\D/g, "").slice(-9)));
    if (existingOpen) {
      throw new HttpError(409, `An open invitation for this phone number already exists on this unit (token ${existingOpen.invite_token.slice(0, 8)}...).`);
    }

    const inviteToken = randomUuid().replace(/-/g, "");
    const tenantPhoneStored = canonicalPhoneCompact(phone);

    const { data: inserted, error } = await db
      .from("tenant_invitations")
      .insert({
        owner_invite_code: owner.owner_invite_code || "OWN-RW",
        unit_id: unit.id,
        owner_id: owner.id,
        status: "pending_tenant",
        monthly_rent_rwf: rent,
        invite_token: inviteToken,
        tenant_phone: tenantPhoneStored,
        tenant_full_name: fullName,
        tenant_national_id: nationalId,
      })
      .select("*")
      .single();
    if (error || !inserted) throw new HttpError(500, error?.message ?? "Could not create invitation.");

    const terms: InviteTermsData & Record<string, unknown> = {
      invite_token: inviteToken,
      tenant_full_name: fullName,
      tenant_national_id: nationalId,
      service_charge_rwf: service,
      deposit_rwf: deposit,
      due_day_of_month: dueDay,
      grace_period_days: grace,
      advance_months: advance,
      start_date: start,
      end_date: end,
      business_name: (body.business_name ?? (propData as PropertyRow).building_name).slice(0, 120),
    };
    await insertDoc({
      collection: "invite_terms",
      userId: owner.id,
      ref: inviteToken,
      status: "active",
      data: terms,
    });

    const existingTenant = await findUserByPhone(tenantPhoneStored);
    if (existingTenant) {
      await notifyUser({
        userId: existingTenant.id,
        title: "Lease invitation received",
        body: `${owner.full_name} invited you to lease unit ${unit.unit_number} at ${formatRwf(rent)}/month. Open your invite link to review terms and accept.`,
        title_key: "ui.notif.inviteReceived.title",
        body_key: "ui.notif.inviteReceived.body",
        vars: { name: owner.full_name, unit: unit.unit_number, rent: formatRwf(rent) },
        type: "lease_created",
        href: `/invite/${inviteToken}`,
        dedupeKey: `invite-${inviteToken}`,
      });
    }

    return NextResponse.json({ invitation: inserted as TenantInvitationRow, invite_token: inviteToken, terms }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
