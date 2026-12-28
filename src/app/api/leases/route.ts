import { NextResponse } from "next/server";
import { maskNationalId } from "@/lib/identity";
import type { LeaseRow, PropertyRow, UnitRow, UserRow } from "@/lib/data";
import { authenticateRequest, handleRouteError } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { user, role } = await authenticateRequest(req);
    const db = getServerSupabase();
    const col = role === "owner" ? "owner_id" : "tenant_id";
    const { data: leaseData, error } = await db
      .from("leases")
      .select("*")
      .eq(col, user.id)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    const leases = (leaseData ?? []) as LeaseRow[];
    let properties: PropertyRow[] = [];
    if (role === "owner") {
      const { data: ownProps } = await db.from("properties").select("*").eq("owner_id", user.id);
      properties = (ownProps ?? []) as PropertyRow[];
    }
    const leaseUnitIds = Array.from(new Set(leases.map((l) => l.unit_id).filter(Boolean))) as string[];
    const counterpartyIds = Array.from(
      new Set(leases.map((l) => (role === "owner" ? l.tenant_id : l.owner_id)).filter(Boolean)),
    ) as string[];

    const [unitRes, userRes] = await Promise.all([
      leaseUnitIds.length ? db.from("units").select("*").in("id", leaseUnitIds) : Promise.resolve({ data: [] }),
      counterpartyIds.length ? db.from("users").select("*").in("id", counterpartyIds) : Promise.resolve({ data: [] }),
    ]);
    const unitMap = new Map<string, UnitRow>();
    for (const u of (unitRes.data ?? []) as UnitRow[]) unitMap.set(u.id, u);

    if (role === "owner" && properties.length) {
      const propIds = properties.map((p) => p.id);
      const { data: ownUnitRows } = await db.from("units").select("*").in("property_id", propIds);
      for (const u of (ownUnitRows ?? []) as UnitRow[]) unitMap.set(u.id, u);
    }

    const units = Array.from(unitMap.values());
    if (!properties.length) {
      const propertyIds = Array.from(new Set(units.map((u) => u.property_id).filter(Boolean)));
      const { data: propData } = propertyIds.length
        ? await db.from("properties").select("*").in("id", propertyIds)
        : { data: [] };
      properties = (propData ?? []) as PropertyRow[];
    }

    // Include self (full own record) and counterparties with National IDs masked.
    const users: UserRow[] = [user];
    for (const u of (userRes.data ?? []) as UserRow[]) {
      users.push({ ...u, national_id: maskNationalId(u.national_id) });
    }

    return NextResponse.json({ leases, units, properties, users, role });
  } catch (error) {
    return handleRouteError(error);
  }
}
