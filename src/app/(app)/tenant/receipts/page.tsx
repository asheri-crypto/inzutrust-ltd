"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, QrCode } from "lucide-react";
import { FeeLedgerPanel } from "@/components/FeeLedgerPanel";
import { EmptyState, ErrorBanner, PageHeader } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { apiFetch } from "@/lib/auth";
import { downloadPaymentReceiptPdf, resolveReceiptLifecycle } from "@/lib/production-pdf";
import { formatRwf, paymentMethodLabel, type LeaseRow, type PaymentRow, type UserRow } from "@/lib/data";

interface EnrichedPayment extends PaymentRow {
  lifecycle_status?: string;
}

export default function TenantReceiptsPage() {
  const { t, activeUser } = useAppContext();
  const [payments, setPayments] = useState<EnrichedPayment[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.all([
      apiFetch<{ payments: EnrichedPayment[] }>("/api/payments"),
      apiFetch<{ leases: LeaseRow[]; users: UserRow[] }>("/api/leases"),
    ]).then(([payResult, leaseResult]) => {
      if (!active) return;
      setPayments(payResult.payments);
      setLeases(leaseResult.leases);
      setUsers(leaseResult.users);
      setError(null);
      setLoading(false);
    }).catch((e) => {
      if (!active) return;
      setError(e instanceof Error ? e.message : t("ui.err.loadReceipts"));
      setLoading(false);
    });
    return () => { active = false; };
  }, [activeUser, t]);

  const exportPdf = async (payment: EnrichedPayment) => {
    const lease = leases.find((l) => l.id === payment.lease_id) ?? null;
    const owner = users.find((u) => u.id === lease?.owner_id) ?? null;
    await downloadPaymentReceiptPdf(payment, lease, activeUser, owner, window.location.origin, resolveReceiptLifecycle(payment));
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("receipts.eyebrow")} title={t("receipts.title")} subtitle={t("receipts.subtitle")} />
      {error && <ErrorBanner message={error} title={t("ui.common.notice")} />}

      {loading ? (
        <p className="text-sm text-ink-muted">{t("common.loading")}…</p>
      ) : !payments.length ? (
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
            const lifecycle = resolveReceiptLifecycle(payment);
            const rentAmount = Number(payment.rent_amount_paid_rwf ?? ((lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0)));
            const total = Number(payment.total_paid_rwf ?? (rentAmount + (payment.platform_fee_rwf || 2000)));
            const badgeClass =
              lifecycle === "verified"
                ? "bg-emerald-trust text-white"
                : lifecycle === "rejected"
                  ? "bg-red-600 text-white"
                  : "bg-amber-500 text-obsidian";
            const badgeText =
              lifecycle === "verified"
                ? t("ui.status.paymentVerified")
                : lifecycle === "rejected"
                  ? t("ui.status.paymentNotConfirmed")
                  : t("ui.status.pendingConfirmation");
            return (
              <article key={payment.id} className="executive-card flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[0.65rem] uppercase tracking-wider text-ink-muted">{t("receipts.code")}</p>
                    <h2 className="mt-1 font-mono text-base font-bold text-ink">{payment.receipt_code}</h2>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[0.6rem] font-bold ${badgeClass}`}>{badgeText}</span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div><dt className="text-ink-muted">{t("receipts.date")}</dt><dd className="mt-0.5 font-mono font-semibold text-ink">{(payment.paid_at ?? payment.created_at).slice(0, 10)}</dd></div>
                  <div><dt className="text-ink-muted">{t("receipts.method")}</dt><dd className="mt-0.5 font-semibold text-ink">{paymentMethodLabel(payment.payment_method)}</dd></div>
                  <div><dt className="text-ink-muted">{t("ui.receipts.rentPlusService")}</dt><dd className="mt-0.5 font-mono text-ink">{formatRwf(rentAmount)}</dd></div>
                  <div><dt className="text-ink-muted">{t("receipts.verificationFee")}</dt><dd className="mt-0.5 font-mono text-ink">{formatRwf(payment.platform_fee_rwf || 2000)}</dd></div>
                  <div className="col-span-2"><dt className="text-ink-muted">{t("pay.total")}</dt><dd className="mt-0.5 font-display text-lg font-extrabold text-emerald-trust">{formatRwf(total)}</dd></div>
                </dl>
                <p className="mt-3 text-[0.68rem] text-ink-muted">
                  {lifecycle === "verified"
                    ? t("ui.receipts.lifecycleVerified")
                    : lifecycle === "rejected"
                      ? t("ui.receipts.lifecycleRejected")
                      : t("ui.receipts.lifecyclePending")}
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={() => void exportPdf(payment)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {lifecycle === "verified" ? t("receipts.downloadPdf") : t("ui.doc.downloadPendingSlipPdf")}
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
