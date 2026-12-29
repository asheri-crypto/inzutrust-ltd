import { NextResponse } from "next/server";
import {
  BANK_INTEGRITY_FEE_RWF,
  RENT_VERIFICATION_FEE_RWF,
  TENANT_SCREENING_FEE_RWF,
  type BankIntegrityCheckRow,
  type PassportCheckRow,
} from "@/lib/data";
import { authenticateRequest, financialRole, handleRouteError } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { listPaymentsForUser } from "@/lib/server/payments";
import { listDocs } from "@/lib/server/store";
import type { FeeLedgerItem } from "@/lib/production-pdf";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    const { user, role } = auth;
    const url = new URL(req.url);
    const tenantScope = url.searchParams.get("tenant_id");

    // Security: non-owners may only scope to themselves; owners only to their own lease portfolio.
    const effectiveTenantId = role === "tenant" ? user.id : tenantScope || null;
    const payments = await listPaymentsForUser(user, financialRole(role));
    const db = getServerSupabase();

    const items: FeeLedgerItem[] = [];
    for (const p of payments) {
      if (effectiveTenantId && p.tenant_id !== effectiveTenantId) continue;
      // Only verified rent payments have an earned rent-verification fee.
      if (p.lifecycle_status !== "verified") continue;
      items.push({
        date: p.paid_at ?? p.created_at,
        category: "Rent verification fee",
        reference: p.receipt_code,
        amount_rwf: Number(p.platform_fee_rwf) || RENT_VERIFICATION_FEE_RWF,
      });
    }

    if (role === "owner") {
      // Screening & bank fees are paid by the landlord/requester who initiated the check.
      const [screenRes, bankRes, docList] = await Promise.all([
        db.from("passport_checks").select("*").eq("requester_owner_id", user.id).order("created_at", { ascending: false }),
        db.from("bank_integrity_checks").select("*").order("created_at", { ascending: false }),
        listDocs<Record<string, unknown>>("document", { userId: user.id, limit: 2000 }),
      ]);
      const ownDocCheckIds = new Set(
        docList.docs.filter((d) => d.data.kind === "bank" && d.data.requester_id === user.id).map((d) => String(d.data.check_id)),
      );
      for (const s of (screenRes.data ?? []) as PassportCheckRow[]) {
        items.push({
          date: s.created_at,
          category: "Tenant screening fee",
          reference: `PSP-${s.id.slice(0, 8).toUpperCase()}`,
          amount_rwf: Number(s.screening_fee_rwf) || TENANT_SCREENING_FEE_RWF,
        });
      }
      for (const b of (bankRes.data ?? []) as BankIntegrityCheckRow[]) {
        if (!ownDocCheckIds.has(b.id)) continue;
        items.push({
          date: b.created_at,
          category: "Bank integrity check fee",
          reference: b.verification_ref || `BIC-${b.id.slice(0, 8).toUpperCase()}`,
          amount_rwf: BANK_INTEGRITY_FEE_RWF,
        });
      }
    }

    items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const rentVerificationTotal = items.filter((i) => i.category.startsWith("Rent")).reduce((s, i) => s + i.amount_rwf, 0);
    const screeningTotal = items.filter((i) => i.category.startsWith("Tenant")).reduce((s, i) => s + i.amount_rwf, 0);
    const bankIntegrityTotal = items.filter((i) => i.category.startsWith("Bank")).reduce((s, i) => s + i.amount_rwf, 0);

    return NextResponse.json({
      items,
      rentVerificationTotal,
      screeningTotal,
      bankIntegrityTotal,
      grandTotal: rentVerificationTotal + screeningTotal + bankIntegrityTotal,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
