import {
  BANK_INTEGRITY_FEE_RWF,
  RENT_VERIFICATION_FEE_RWF,
  TENANT_SCREENING_FEE_RWF,
  fetchRows,
  insertRow,
  makeCode,
  type BankIntegrityCheckRow,
  type PassportCheckRow,
  type PaymentRow,
  type SupportTicketRow,
} from "@/lib/data";
import type { FeeLedgerItem } from "@/lib/production-pdf";

export interface LedgerSummary {
  items: FeeLedgerItem[];
  rentVerificationTotal: number;
  screeningTotal: number;
  bankIntegrityTotal: number;
  grandTotal: number;
  error: string | null;
}

export async function buildFeeLedger(scope?: {
  tenant_id?: string;
  owner_lease_ids?: string[];
}): Promise<LedgerSummary> {
  const [payments, screenings, bankChecks] = await Promise.all([
    fetchRows<PaymentRow>("payments", { order: ["created_at", { ascending: false }] }),
    fetchRows<PassportCheckRow>("passport_checks", { order: ["created_at", { ascending: false }] }),
    fetchRows<BankIntegrityCheckRow>("bank_integrity_checks", { order: ["created_at", { ascending: false }] }),
  ]);
  const error = payments.error ?? screenings.error ?? bankChecks.error;
  let payRows = payments.rows;
  if (scope?.tenant_id) payRows = payRows.filter((p) => p.tenant_id === scope.tenant_id);
  if (scope?.owner_lease_ids) payRows = payRows.filter((p) => scope.owner_lease_ids!.includes(p.lease_id));
  let screenRows = screenings.rows;
  if (scope?.tenant_id) screenRows = screenRows.filter((s) => s.tenant_id === scope!.tenant_id);
  let bankRows = bankChecks.rows;
  if (scope?.tenant_id) bankRows = bankRows.filter((b) => b.tenant_id === scope!.tenant_id);

  const items: FeeLedgerItem[] = [
    ...payRows.map((p) => ({
      date: p.paid_at ?? p.created_at,
      category: "Rent verification fee (2,000 RWF)",
      reference: p.receipt_code,
      amount_rwf: p.platform_fee_rwf || RENT_VERIFICATION_FEE_RWF,
    })),
    ...screenRows.map((s) => ({
      date: s.created_at,
      category: "Tenant screening fee (1,000 RWF)",
      reference: `PSP-${s.id.slice(0, 8).toUpperCase()}`,
      amount_rwf: s.screening_fee_rwf || TENANT_SCREENING_FEE_RWF,
    })),
    ...bankRows.map((b) => ({
      date: b.created_at,
      category: "Bank integrity check fee (3,000 RWF)",
      reference: `BIC-${b.id.slice(0, 8).toUpperCase()}`,
      amount_rwf: BANK_INTEGRITY_FEE_RWF,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const rentVerificationTotal = items
    .filter((i) => i.category.startsWith("Rent"))
    .reduce((sum, i) => sum + i.amount_rwf, 0);
  const screeningTotal = items
    .filter((i) => i.category.startsWith("Tenant"))
    .reduce((sum, i) => sum + i.amount_rwf, 0);
  const bankIntegrityTotal = items
    .filter((i) => i.category.startsWith("Bank"))
    .reduce((sum, i) => sum + i.amount_rwf, 0);

  return {
    items,
    rentVerificationTotal,
    screeningTotal,
    bankIntegrityTotal,
    grandTotal: rentVerificationTotal + screeningTotal + bankIntegrityTotal,
    error,
  };
}

/** Persists a QR-verifiable statement snapshot in Supabase support_tickets. */
export async function recordFeeStatement(
  userId: string,
  scopeLabel: string,
  items: FeeLedgerItem[],
): Promise<{ code: string; error: string | null }> {
  const code = makeCode("FEE", 6);
  const { error } = await insertRow<SupportTicketRow>("support_tickets", {
    user_id: userId,
    category: "fee_statement",
    subject: code,
    status: "resolved",
    description: JSON.stringify({ scope: scopeLabel, items, total_rwf: items.reduce((s, i) => s + i.amount_rwf, 0) }),
  });
  return { code, error };
}
