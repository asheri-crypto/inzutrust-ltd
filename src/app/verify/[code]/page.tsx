"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Download, QrCode, ShieldCheck } from "lucide-react";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { downloadPaymentReceiptPdf } from "@/lib/production-pdf";
import { fetchRows, formatRwf, type LeaseRow, type PaymentRow, type SupportTicketRow, type TrustScoreRow, type UserRow } from "@/lib/data";

interface VerificationResult {
  kind: string;
  reference: string;
  issuedTo: string;
  issuedAt: string;
  amount: string;
  method: string;
  payment?: PaymentRow;
  lease?: LeaseRow;
}

export default function VerifyCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { t } = useAppContext();
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { code: resolved } = await params;
      if (!active) return;
      setLoading(true);
      const [payRes, leaseRes, scoreRes, ticketRes, userRes] = await Promise.all([
        fetchRows<PaymentRow>("payments", { eq: { receipt_code: resolved }, limit: 1 }),
        fetchRows<LeaseRow>("leases", { eq: { lease_ref: resolved }, limit: 1 }),
        fetchRows<TrustScoreRow>("trust_scores", { eq: { passport_code: resolved }, limit: 1 }),
        fetchRows<SupportTicketRow>("support_tickets", { eq: { subject: resolved }, limit: 1 }),
        fetchRows<UserRow>("users", { limit: 500 }),
      ]);
      if (!active) return;
      setUsers(userRes.rows);
      setError(payRes.error ?? leaseRes.error ?? scoreRes.error ?? ticketRes.error ?? userRes.error);
      const nameOf = (id: string) => userRes.rows.find((u) => u.id === id)?.full_name ?? id;

      if (payRes.rows[0]) {
        const payment = payRes.rows[0];
        const lease = leaseRes.rows.find((l) => l.id === payment.lease_id) ?? null;
        setResult({
          kind: "Verified Rent Receipt",
          reference: payment.receipt_code,
          issuedTo: nameOf(payment.tenant_id),
          issuedAt: payment.paid_at ?? payment.created_at,
          amount: formatRwf((lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0) + payment.platform_fee_rwf),
          method: payment.payment_method.toUpperCase(),
          payment,
          lease: lease ?? undefined,
        });
      } else if (leaseRes.rows[0]) {
        const lease = leaseRes.rows[0];
        setResult({
          kind: "Verified Digital Lease",
          reference: lease.lease_ref,
          issuedTo: nameOf(lease.tenant_id),
          issuedAt: lease.created_at,
          amount: formatRwf(lease.monthly_rent_rwf + lease.service_charge_rwf),
          method: `Due day ${lease.due_day_of_month} · ${lease.grace_period_days}d grace`,
          lease,
        });
      } else if (scoreRes.rows[0]) {
        const score = scoreRes.rows[0];
        setResult({
          kind: "Verified Trust Passport",
          reference: score.passport_code,
          issuedTo: nameOf(score.user_id),
          issuedAt: score.updated_at,
          amount: `${score.total_score} / 1000`,
          method: score.tier,
        });
      } else if (ticketRes.rows[0]) {
        const ticket = ticketRes.rows[0];
        let total = "-";
        try {
          const payload = JSON.parse(ticket.description ?? "{}") as { total_rwf?: number };
          if (typeof payload.total_rwf === "number") total = formatRwf(payload.total_rwf);
        } catch { /* ignore */ }
        setResult({
          kind: `Verified ${ticket.category.replace("_", " ")}`,
          reference: ticket.subject,
          issuedTo: nameOf(ticket.user_id),
          issuedAt: ticket.created_at,
          amount: total,
          method: ticket.status.toUpperCase(),
        });
      } else {
        setResult(null);
      }
      setLoading(false);
    })();
    return () => { active = false; };
  }, [params]);

  const downloadPdf = async () => {
    if (!result?.payment) return;
    const tenant = users.find((u) => u.id === result.payment!.tenant_id) ?? null;
    const owner = users.find((u) => u.id === result.lease?.owner_id) ?? null;
    await downloadPaymentReceiptPdf(result.payment, result.lease ?? null, tenant, owner);
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/" className="text-xs font-semibold text-ink-muted hover:text-ink">← {t("verify.backHome")}</Link>
          <span className="font-mono text-[0.65rem] uppercase tracking-wider text-emerald-trust">{t("verify.eyebrow")}</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
        <PageHeader eyebrow={t("verify.eyebrow")} title={t("verify.seal")} subtitle={t("verify.sealSub")} />
        {error && <ErrorBanner message={error} />}

        {loading ? (
          <p className="executive-card p-8 text-center text-sm text-ink-muted">{t("common.loading")}…</p>
        ) : !result ? (
          <EmptyState title={t("verify.invalidTitle")} body={t("verify.invalidBody")} action={
            <Link href="/" className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">{t("verify.checkAnother")}</Link>
          } />
        ) : (
          <section className="executive-card p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-emerald-trust">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <div>
                  <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-emerald-trust">{t("verify.verifiedNow")}</p>
                  <h2 className="mt-1 font-display text-xl font-extrabold text-ink">{result.kind}</h2>
                </div>
              </div>
              <span className="flex h-16 w-16 items-center justify-center rounded-xl border border-line bg-surface-muted text-emerald-trust">
                <QrCode className="h-9 w-9" />
              </span>
            </div>
            <p className="mt-4 font-mono text-sm font-bold text-emerald-trust">{result.reference}</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <StatCard label={t("verify.issuedTo")} value={result.issuedTo} />
              <StatCard label={t("verify.issuedAt")} value={result.issuedAt.slice(0, 10)} accent="neutral" />
              <StatCard label={t("verify.amount")} value={result.amount} accent="gold" />
              <StatCard label={t("verify.method")} value={result.method} accent="neutral" />
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              {result.payment && (
                <button type="button" onClick={() => void downloadPdf()} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
                  <Download className="h-3.5 w-3.5" />
                  {t("verify.downloadPdf")}
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                <ShieldCheck className="h-4 w-4 text-emerald-trust" />
                {t("verify.qrCaption")}
              </span>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
