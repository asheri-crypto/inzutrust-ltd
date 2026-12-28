import { NextResponse } from "next/server";
import type { PropertyRow, TenantInvitationRow, UnitRow } from "@/lib/data";
import { handleRouteError, HttpError } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { findDoc } from "@/lib/server/store";
import type { InviteTermsData } from "@/lib/server/leases";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    if (!token || token.length < 8) throw new HttpError(404, "Invalid invitation link.");
    const db = getServerSupabase();
    const { data } = await db.from("tenant_invitations").select("*").eq("invite_token", token).maybeSingle();
    if (!data) throw new HttpError(404, "This invitation link was not found.");
    const invitation = data as TenantInvitationRow;
    if (invitation.tenant_full_name === "SYS-IGNORE") throw new HttpError(404, "This invitation link was not found.");

    const [unitRes, ownerRes, termsDoc] = await Promise.all([
      invitation.unit_id
        ? db.from("units").select("*").eq("id", invitation.unit_id).maybeSingle()
        : Promise.resolve({ data: null }),
      db.from("users").select("full_name, phone, owner_invite_code").eq("id", invitation.owner_id).maybeSingle(),
      findDoc<InviteTermsData>("invite_terms", token),
    ]);

    const unit = (unitRes.data as UnitRow | null) ?? null;
    const { data: propData } = unit
      ? await db.from("properties").select("*").eq("id", unit.property_id).maybeSingle()
      : { data: null };
    const property = (propData as PropertyRow | null) ?? null;
    const terms = termsDoc?.data;

    const start = terms?.start_date || new Date().toISOString().slice(0, 10);
    const endFallback = new Date(`${start}T00:00:00Z`);
    endFallback.setUTCFullYear(endFallback.getUTCFullYear() + 1);

    return NextResponse.json({
      invitation: {
        id: invitation.id,
        invite_token: invitation.invite_token,
        status: invitation.status,
        monthly_rent_rwf: invitation.monthly_rent_rwf,
        tenant_full_name: invitation.tenant_full_name || terms?.tenant_full_name || "Invited Tenant",
        tenant_phone_masked: `+250 ••• ••• ${invitation.tenant_phone.replace(/\D/g, "").slice(-3)}`,
        tenant_phone_last3: invitation.tenant_phone.replace(/\D/g, "").slice(-3),
        tenant_national_id_masked: `••••••••••••${invitation.tenant_national_id.slice(-4)}`,
        owner_invite_code: invitation.owner_invite_code,
        created_at: invitation.created_at,
      },
      terms: {
        monthly_rent_rwf: invitation.monthly_rent_rwf,
        service_charge_rwf: terms?.service_charge_rwf ?? unit?.service_charge_rwf ?? 0,
        deposit_rwf: terms?.deposit_rwf ?? invitation.monthly_rent_rwf,
        due_day_of_month: terms?.due_day_of_month ?? 5,
        grace_period_days: terms?.grace_period_days ?? 3,
        advance_months: terms?.advance_months ?? 1,
        start_date: start,
        end_date: terms?.end_date || endFallback.toISOString().slice(0, 10),
      },
      unit: unit
        ? { unit_number: unit.unit_number, unit_type: unit.unit_type, status: unit.status }
        : null,
      property: property
        ? { building_name: property.building_name, district: property.district, sector: property.sector }
        : null,
      owner: {
        full_name: ownerRes.data?.full_name ?? "Property Owner",
        phone: ownerRes.data?.phone ?? "",
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
