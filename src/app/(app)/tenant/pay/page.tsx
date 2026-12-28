"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, CreditCard } from "lucide-react";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { ShareLinks } from "@/components/ShareLinks";
import { EmptyState, ErrorBanner, PageHeader } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { downloadPaymentReceiptPdf } from "@/lib/production-pdf";
import {
  RENT_VERIFICATION_FEE_RWF,
  currentBillingMonth,
  dueDateForMonth,
  fetchRows,
  formatRwf,
  insertRow,
  makeCode,
  randomDigits,
  type LeaseRow,
  type PaymentRow,
  type UserRow,
} from "@/lib/data";

const METHODS = [
  { value: "momo", label: "MTN MoMo" },
  { value: "airtel", label: "Airtel Money" },
  { value: "bank", label: "Bank Transfer" },
  { value: "ussd", label: "USSD *801*909#" },
];

export default function PayRentPage() {
  const { t, activeUser, activeScore } = useAppContext();
  const [lease, setLease] = useState<LeaseRow | null>(null);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [owners, setOwners] = useState<UserRow[]>([]);
  const [method, setMethod] = useState("momo");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PaymentRow | null>(null);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.all([
      fetchRows<LeaseRow>("leases", { eq: { tenant_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
      fetchRows<PaymentRow>("payments", { eq: { tenant_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
      fetchRows<UserRow>("users", { limit: 500 }),
    ]).then(([leaseRes, payRes, userRes]) => {
      if (!active) return;
      setLease(leaseRes.rows.find((l) => l.status === "active") ?? leaseRes.rows[0] ?? null);
      setPayments(payRes.rows);
      setOwners(userRes.rows);
      setPhone(activeUser.phone);
      setError(leaseRes.error ?? payRes.error ?? userRes.error);
    });
    return () => { active = false; };
  }, [activeUser]);

  const totalDue = (lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0) + RENT_VERIFICATION_FEE_RWF;
  const owner = owners.find((u) => u.id === lease?.owner_id) ?? null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeUser || !lease) return;
    setBusy(true);
    setError(null);
    const due = dueDateForMonth(lease.due_day_of_month);
    const daysLate = Math.max(0, Math.floor((Date.now() - due.getTime()) / 86_400_000) - (lease.grace_period_days ?? 0));
    const { row, error: insertError } = await insertRow<PaymentRow>("payments", {
      tenant_id: activeUser.id,
      lease_id: lease.id,
      status: "verified",
      platform_fee_rwf: RENT_VERIFICATION_FEE_RWF,
      payment_method: method,
      paid_at: new Date().toISOString(),
      due_date: due.toISOString().slice(0, 10),
      receipt_code: makeCode("INZ", 6),
      transaction_ref: `TXN-${randomDigits(8)}`,
      billing_month: currentBillingMonth(),
      days_late: daysLate,
    });
    setBusy(false);
    if (insertError || !row) { setError(insertError ?? "Could not record payment."); return; }
    setReceipt(row);
    setPayments((prev) => [row, ...prev]);
    await downloadPaymentReceiptPdf(row, lease, activeUser, owner);
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("gateway.eyebrow")} title={t("nav.payRent")} subtitle={t("empty.paymentsBody")} />
      {error && <ErrorBanner message={error} />}
      <GraceCountdownBanner lease={lease} />

      {!lease ? (
        <EmptyState title={t("empty.leases")} body={t("empty.leasesBody")} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          <form onSubmit={(e) => void submit(e)} className="executive-card space-y-4 p-6 lg:col-span-3">
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-emerald-trust" />
              <h2 className="font-display text-lg font-bold text-ink">{lease.lease_ref}</h2>
            </div>
            <div className="rounded-xl border border-line bg-surface-muted/60 p-4 text-xs">
              <div className="flex justify-between py-1"><span className="text-ink-muted">Monthly rent</span><span className="font-mono text-ink">{formatRwf(lease.monthly_rent_rwf)}</span></div>
              <div className="flex justify-between py-1"><span className="text-ink-muted">Service charge</span><span className="font-mono text-ink">{formatRwf(lease.service_charge_rwf)}</span></div>
              <div className="flex justify-between py-1"><span className="text-ink-muted">{t("ledger.rentFee")}</span><span className="font-mono text-ink">{formatRwf(RENT_VERIFICATION_FEE_RWF)}</span></div>
              <div className="mt-2 flex justify-between border-t border-line pt-2 font-bold"><span className="text-ink">Total</span><span className="font-mono text-emerald-trust">{formatRwf(totalDue)}</span></div>
            </div>
            <div>
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted">Payment method</span>
              <div className="grid grid-cols-2 gap-2">
                {METHODS.map((m) => (
                  <button key={m.value} type="button" onClick={() => setMethod(m.value)}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${method === m.value ? "border-emerald-trust bg-accent-soft/60 text-emerald-trust" : "border-line bg-surface text-ink-muted"}`}>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="pay-phone" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted">Payer phone</label>
              <input id="pay-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-line bg-canvas px-4 py-3 text-sm text-ink focus:border-emerald-trust focus:outline-none" />
            </div>
            <button type="submit" disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-trust px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B7F75] disabled:opacity-60">
              <CheckCircle2 className="h-4 w-4" />
              {busy ? t("common.loading") : `Pay ${formatRwf(totalDue)}`}
            </button>
            {receipt && (
              <div className="rounded-xl border border-emerald-trust/40 bg-accent-soft/50 p-4 text-xs text-emerald-trust">
                <p className="font-bold">Verified receipt {receipt.receipt_code}</p>
                <p className="mt-1 text-ink-muted">Saved to Supabase · PDF downloaded · QR verification ready</p>
                <Link href={`/verify/${receipt.receipt_code}`} className="mt-2 inline-block font-semibold underline">
                  /verify/{receipt.receipt_code} →
                </Link>
              </div>
            )}
          </form>

          <aside className="space-y-5 lg:col-span-2">
            <div className="executive-card p-5">
              <p className="font-mono text-[0.64rem] uppercase tracking-[0.18em] text-emerald-trust">{t("share.consentTitle")}</p>
              <p className="mt-2 font-mono text-xl font-bold tracking-[0.25em] text-ink">{activeScore?.passport_code ?? "PENDING"}</p>
              <p className="mt-2 text-xs text-ink-muted">{t("share.consentMessage").replace("{code}", activeScore?.passport_code ?? "")}</p>
              <div className="mt-4"><ShareLinks kind="consent" code={activeScore?.passport_code ?? ""} /></div>
            </div>
            <div className="executive-card p-5">
              <h3 className="font-display text-sm font-bold text-ink">Payment history</h3>
              {payments.length ? (
                <ul className="mt-3 space-y-2 text-xs">
                  {payments.slice(0, 5).map((p) => (
                    <li key={p.id} className="flex justify-between gap-2 border-b border-line pb-2">
                      <span className="font-mono text-ink">{p.receipt_code}</span>
                      <span className="text-ink-muted">{(p.paid_at ?? p.created_at).slice(0, 10)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-ink-muted">{t("empty.receipts")}</p>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
