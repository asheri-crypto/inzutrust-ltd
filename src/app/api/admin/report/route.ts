import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, requireSuperAdmin } from "@/lib/server/auth";
import { loadAdminOverview } from "@/lib/server/admin-data";
import { makeCode } from "@/lib/data";
import { insertDoc } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireSuperAdmin(auth);
    const overview = await loadAdminOverview();
    const code = makeCode("BOARD");
    const items = [
      { date: overview.generatedAt.slice(0, 10), category: "Rent volume", reference: `${overview.rent.verified_payments} verified payments`, amount_rwf: overview.rent.verified_rent_volume_rwf },
      { date: overview.generatedAt.slice(0, 10), category: "Payment fees", reference: `${overview.revenue.payment_fee_each_rwf} RWF each`, amount_rwf: overview.revenue.payment_fees_rwf },
      { date: overview.generatedAt.slice(0, 10), category: "Tenant checks", reference: `${overview.revenue.tenant_check_fee_each_rwf} RWF each`, amount_rwf: overview.revenue.tenant_checks_rwf },
      { date: overview.generatedAt.slice(0, 10), category: "Bank checks", reference: `${overview.revenue.bank_check_fee_each_rwf} RWF each`, amount_rwf: overview.revenue.bank_checks_rwf },
    ];
    const { error } = await insertDoc({
      collection: "document",
      userId: auth.user.id,
      ref: code,
      status: "issued",
      data: {
        kind: "board_summary",
        scope: "Executive Board Summary — Live Supabase KPIs",
        issued_to: auth.user.full_name,
        items,
        total_rwf: overview.revenue.total_rwf,
        summary: `Users: ${overview.users.total} · Properties: ${overview.properties.total} · Avg Trust Score: ${overview.trust.average_score}/100 · Bank Certificates: ${overview.trust.bank_integrity_certificates}`,
        overview,
      },
    });
    if (error) return NextResponse.json({ error }, { status: 500 });
    return NextResponse.json({ code, verifyUrl: `/verify/${code}`, overview });
  } catch (error) {
    return handleRouteError(error);
  }
}
