import { apiFetch } from "@/lib/auth";
import type { FeeLedgerItem } from "@/lib/production-pdf";

export interface LedgerSummary {
  items: FeeLedgerItem[];
  rentVerificationTotal: number;
  screeningTotal: number;
  bankIntegrityTotal: number;
  grandTotal: number;
  error: string | null;
}

/** Scoped, verified-only fee ledger loaded from the authenticated server API. */
export async function buildFeeLedger(_scope?: {
  tenant_id?: string;
  owner_lease_ids?: string[];
}): Promise<LedgerSummary> {
  try {
    const params = new URLSearchParams();
    if (_scope?.tenant_id) params.set("tenant_id", _scope.tenant_id);
    const qs = params.toString();
    const res = await apiFetch<Omit<LedgerSummary, "error">>(`/api/fees/ledger${qs ? `?${qs}` : ""}`);
    return { ...res, error: null };
  } catch (e) {
    return {
      items: [],
      rentVerificationTotal: 0,
      screeningTotal: 0,
      bankIntegrityTotal: 0,
      grandTotal: 0,
      error: e instanceof Error ? e.message : "Could not load fee ledger.",
    };
  }
}

/** Persists a QR-verifiable FEE- statement snapshot via the server API. */
export async function recordFeeStatement(
  _userId: string,
  scopeLabel: string,
  items: FeeLedgerItem[],
): Promise<{ code: string; error: string | null }> {
  try {
    const res = await apiFetch<{ code: string }>("/api/fees/statement", {
      method: "POST",
      body: JSON.stringify({ scope: scopeLabel, items }),
    });
    return { code: res.code, error: null };
  } catch (e) {
    return { code: "", error: e instanceof Error ? e.message : "Could not record fee statement." };
  }
}
