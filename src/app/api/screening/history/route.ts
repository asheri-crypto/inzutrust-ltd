import { NextResponse } from "next/server";
import { isPaymentVerified, type PassportCheckRow } from "@/lib/data";
import { maskNationalId } from "@/lib/identity";
import { authenticateRequest, handleRouteError, requireOwner } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { listDocs } from "@/lib/server/store";
import { usersByIds } from "@/lib/server/users";

export const dynamic = "force-dynamic";

interface ScreeningHistoryItem {
  ref: string;
  check: PassportCheckRow;
  score: { total_score: number; tier: string; passport_code: string } | null;
  tenant: { id: string; full_name: string; phone: string; national_id_masked: string; kyc_status: string | null };
  stats: { verified_count: number; on_time_count: number; late_count: number };
}

export async function GET(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireOwner(auth);
    const db = getServerSupabase();
    const { data, error } = await db
      .from("passport_checks")
      .select("*")
      .eq("requester_owner_id", auth.user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    const checks = (data ?? []) as PassportCheckRow[];
    if (!checks.length) return NextResponse.json({ items: [] });

    const tenantIds = Array.from(new Set(checks.map((c) => c.tenant_id)));
    const [{ docs }, tenants, payRes, leaseRes, scoreRes] = await Promise.all([
      listDocs<Record<string, unknown>>("document", {
        userId: auth.user.id,
        limit: 500,
        where: (d) => d.data.kind === "screening",
      }),
      usersByIds(tenantIds),
      db.from("payments").select("id, tenant_id, lease_id, status, days_late").in("tenant_id", tenantIds),
      db.from("leases").select("id, grace_period_days").in("tenant_id", tenantIds),
      db.from("trust_scores").select("user_id, total_score, tier, passport_code").in("user_id", tenantIds),
    ]);

    const docByCheck = new Map<string, Record<string, unknown>>();
    for (const d of docs) {
      if (d.data.requester_id === auth.user.id || !d.data.requester_id) {
        docByCheck.set(String(d.data.check_id ?? ""), d.data);
      }
    }

    const tenantMap = new Map(tenants.map((t) => [t.id, t]));
    const scoreMap = new Map((scoreRes.data ?? []).map((s) => [String(s.user_id), s]));
    const graceMap = new Map((leaseRes.data ?? []).map((l) => [String(l.id), Number(l.grace_period_days) || 0]));
    const payByTenant = new Map<string, { lease_id: string; status: string; days_late: number | null }[]>();
    for (const p of payRes.data ?? []) {
      const tid = String(p.tenant_id);
      const arr = payByTenant.get(tid) ?? [];
      arr.push({ lease_id: String(p.lease_id), status: String(p.status), days_late: (p.days_late as number | null) ?? 0 });
      payByTenant.set(tid, arr);
    }

    const items: ScreeningHistoryItem[] = checks.map((check) => {
      const t = tenantMap.get(check.tenant_id);
      const meta = docByCheck.get(check.id);
      const s = scoreMap.get(check.tenant_id);
      const verifiedPays = (payByTenant.get(check.tenant_id) ?? []).filter((p) => isPaymentVerified(p));
      const onTimeCount = verifiedPays.filter((p) => (p.days_late ?? 0) === 0).length;
      const lateCount = verifiedPays.filter((p) => (p.days_late ?? 0) > (graceMap.get(p.lease_id) ?? 0)).length;
      const tier = String(s?.tier ?? check.verdict_tier ?? meta?.tier ?? "bronze");
      return {
        ref: String(meta?.ref ?? `PSP-${check.id.slice(0, 8).toUpperCase()}`),
        check,
        score: {
          total_score: Number(s?.total_score ?? meta?.score ?? 70),
          tier,
          passport_code: String(s?.passport_code ?? ""),
        },
        tenant: {
          id: check.tenant_id,
          full_name: String(meta?.tenant_name ?? t?.full_name ?? "Tenant"),
          phone: t?.phone ?? "",
          national_id_masked: maskNationalId(t?.national_id),
          kyc_status: t?.kyc_status ?? null,
        },
        stats: {
          verified_count: verifiedPays.length,
          on_time_count: onTimeCount,
          late_count: lateCount,
        },
      };
    });

    return NextResponse.json({ items });
  } catch (error) {
    return handleRouteError(error);
  }
}
