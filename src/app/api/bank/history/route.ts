import { NextResponse } from "next/server";
import { BANK_INTEGRITY_FEE_RWF, type BankIntegrityCheckRow } from "@/lib/data";
import { maskNationalId } from "@/lib/identity";
import { authenticateRequest, handleRouteError, requireOwner } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { listDocs } from "@/lib/server/store";
import { usersByIds } from "@/lib/server/users";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireOwner(auth);
    const db = getServerSupabase();
    const { data, error } = await db
      .from("bank_integrity_checks")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);

    const allRows = (data ?? []) as BankIntegrityCheckRow[];
    // Only checks initiated by this owner (tracked via document metadata), or legacy rows without tracking if institution matches none -> exclude for privacy.
    const { docs } = await listDocs<Record<string, unknown>>("document", {
      userId: auth.user.id,
      limit: 1000,
      where: (d) => d.data.kind === "bank" && d.data.requester_id === auth.user.id,
    });
    const metaByCheck = new Map<string, Record<string, unknown>>();
    for (const d of docs) metaByCheck.set(String(d.data.check_id ?? ""), d.data);

    const ownChecks = allRows.filter((c) => metaByCheck.has(c.id));
    const instIds = Array.from(new Set(ownChecks.map((c) => c.institution_id).filter(Boolean))) as string[];
    const { data: instRows } = instIds.length
      ? await db.from("financial_institutions").select("*").in("id", instIds)
      : { data: [] };
    const instMap = new Map((instRows ?? []).map((r) => [String(r.id), String(r.institution_name)]));

    const tenants = await usersByIds(Array.from(new Set(ownChecks.map((c) => c.tenant_id))));
    const tenantMap = new Map(tenants.map((t) => [t.id, t]));

    const items = ownChecks.slice(0, 100).map((check) => {
      const meta = metaByCheck.get(check.id)!;
      const t = tenantMap.get(check.tenant_id);
      const institutionName = String(meta.institution_name ?? (check.institution_id ? instMap.get(check.institution_id) : null) ?? "Financial Institution");
      return {
        ref: check.verification_ref || `BIC-${check.id.slice(0, 8).toUpperCase()}`,
        check,
        institution_name: institutionName,
        institution_type: String(meta.institution_type ?? "Commercial Bank"),
        fee_rwf: Number(meta.fee_rwf ?? BANK_INTEGRITY_FEE_RWF),
        tenant: {
          id: check.tenant_id,
          full_name: String(meta.tenant_name ?? t?.full_name ?? "Tenant"),
          national_id_masked: maskNationalId(t?.national_id),
        },
      };
    });

    return NextResponse.json({ items });
  } catch (error) {
    return handleRouteError(error);
  }
}
