"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, QrCode } from "lucide-react";
import { FeeLedgerPanel } from "@/components/FeeLedgerPanel";
import { EmptyState, ErrorBanner, PageHeader } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { downloadPaymentReceiptPdf } from "@/lib/production-pdf";
import { fetchRows, formatRwf, type LeaseRow, type PaymentRow, type UserRow } from "@/lib/data";

export default function TenantReceiptsPage() {
  const { t, activeUser } = useAppContext();
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.all([
      fetchRows<PaymentRow>("payments", { eq: { tenant_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
      fetchRows<LeaseRow>("leases", { limit: 500 }),
      fetchRows<UserRow>("users", { limit: 500 }),
    ]).then(([payResult, leaseResult, userResult]) => {
      if (!active) return;
      setPayments(payResult.rows);
      setLeases(leaseResult.rows);
      setUsers(userResult.rows);
      setError(payResult.error ?? leaseResult.error ?? userResult.error);
    });
    return () => { active = false; };
  }, [activeUser]);

  const exportPdf = async (payment: PaymentRow) => {
    const lease = leases.find((l) => l.id === payment.lease_id) ?? null;
    const tenant = users.find((u) => u.id === payment.tenant_id) ?? activeUser ?? null;
    const owner = users.find((u) => u.id === lease?.owner_id) ?? null;
    await downloadPaymentReceiptPdf(payment, lease, tenant, owner);
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("receipts.eyebrow")} title={t("receipts.title")} subtitle={t("receipts.subtitle")} />
      {error && <ErrorBanner message={error} />}

      {!payments.length ? (
        <EmptyState
          title={t("empty.receipts")}
          body={t("empty.paymentsBody")}
          action={
            <Link href="/tenant/pay" className="inline-flex rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
              {t("countdown.payNow")}
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {payments.map((payment) => {
            const lease = leases.find((l) => l.id === payment.lease_id);
            const total = (lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0) + (payment.platform_fee_rwf || 2000);
            return (
              <article key={payment.id} className="executive-card flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[0.65rem] uppercase tracking-wider text-emerald-trust">{t("receipts.code")}</p>
                    <h2 className="mt-1 font-mono text-base font-bold text-ink">{payment.receipt_code}</h2>
                  </div>
                  <span className="rounded-full border border-emerald-trust/40 bg-accent-soft/60 px-2.5 py-1 text-[0.65rem] font-bold uppercase text-emerald-trust">
                    {payment.status}
                  </span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div><dt className="text-ink-muted">{t("receipts.date")}</dt><dd className="mt-0.5 font-mono font-semibold text-ink">{(payment.paid_at ?? payment.created_at).slice(0, 10)}</dd></div>
                  <div><dt className="text-ink-muted">{t("receipts.method")}</dt><dd className="mt-0.5 font-semibold text-ink uppercase">{payment.payment_method}</dd></div>
                  <div><dt className="text-ink-muted">{t("receipts.baseRent")}</dt><dd className="mt-0.5 font-mono text-ink">{formatRwf(lease?.monthly_rent_rwf ?? 0)}</dd></div>
                  <div><dt className="text-ink-muted">{t("receipts.verificationFee")}</dt><dd className="mt-0.5 font-mono text-ink">{formatRwf(payment.platform_fee_rwf || 2000)}</dd></div>
                  <div className="col-span-2"><dt className="text-ink-muted">{t("pay.total")}</dt><dd className="mt-0.5 font-display text-lg font-extrabold text-emerald-trust">{formatRwf(total)}</dd></div>
                </dl>
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={() => void exportPdf(payment)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t("receipts.downloadPdf")}
                  </button>
                  <Link
                    href={`/verify/${payment.receipt_code}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink"
                  >
                    <QrCode className="h-3.5 w-3.5 text-emerald-trust" />
                    {t("receipts.verifyOnline")}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <FeeLedgerPanel scope={{ tenant_id: activeUser?.id }} scopeLabel={`Tenant fee ledger · ${activeUser?.full_name ?? ""}`} />
    </div>
  );
}
