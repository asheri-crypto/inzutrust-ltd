"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { fetchRows, insertRow, type LeaseRow, type PaymentRow, type SupportTicketRow } from "@/lib/data";

export default function TenantScorePage() {
  const { t, activeUser, activeScore, refresh } = useAppContext();
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reason, setReason] = useState("Incorrect payment record");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.all([
      fetchRows<PaymentRow>("payments", { eq: { tenant_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
      fetchRows<LeaseRow>("leases", { eq: { tenant_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
    ]).then(([payResult, leaseResult]) => {
      if (!active) return;
      setPayments(payResult.rows);
      setLeases(leaseResult.rows);
      setError(payResult.error ?? leaseResult.error);
    });
    return () => { active = false; };
  }, [activeUser]);

  const score = activeScore?.total_score ?? 70;
  const normalized = Math.max(0, Math.min(100, Math.round(score / 10)));
  const circumference = 2 * Math.PI * 54;
  const dashOffset = circumference * (1 - normalized / 100);
  const onTime = payments.filter((p) => (p.days_late ?? 0) === 0 && p.status !== "overdue").length;
  const late = payments.filter((p) => (p.days_late ?? 0) > 0 || p.status === "overdue").length;

  const dispute = async () => {
    if (!activeUser || !details.trim()) return;
    setBusy(true);
    const { error: insertError } = await insertRow<SupportTicketRow>("support_tickets", {
      user_id: activeUser.id,
      category: "score_dispute",
      subject: reason,
      status: "open",
      description: details.trim(),
    });
    setBusy(false);
    if (insertError) { setError(insertError); return; }
    setDetails("");
    setNotice(t("score.disputeSuccess"));
    refresh();
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("score.eyebrow")} title={t("score.title")} subtitle={t("score.subtitle")} />
      {error && <ErrorBanner message={error} />}
      <GraceCountdownBanner lease={leases.find((l) => l.status === "active") ?? leases[0] ?? null} />

      <div className="grid gap-5 lg:grid-cols-5">
        <section className="executive-card flex flex-col items-center p-6 text-center lg:col-span-2">
          <ShieldCheck className="h-7 w-7 text-emerald-trust" />
          <p className="mt-2 font-mono text-[0.65rem] uppercase tracking-[0.2em] text-ink-muted">{t("score.currentScore")}</p>
          <div className="relative mt-4 h-36 w-36">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
              <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeWidth="9" className="text-surface-muted" />
              <circle cx="60" cy="60" r="54" fill="none" stroke="#0D9488" strokeWidth="9" strokeLinecap="round"
                strokeDasharray={circumference} strokeDashoffset={dashOffset} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-3xl font-extrabold text-ink">{score}</span>
              <span className="font-mono text-[0.62rem] uppercase tracking-wider text-ink-muted">/ 1000</span>
            </div>
          </div>
          <p className="mt-2 text-sm font-bold text-emerald-trust">{activeScore?.tier ?? "Bronze — New Tenant"}</p>
          <p className="mt-1 font-mono text-xs text-ink-muted">{t("share.pinLabel")}: {activeScore?.passport_code ?? "PENDING"}</p>
        </section>

        <div className="space-y-5 lg:col-span-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label={t("tenant.onTimeMonths")} value={String(onTime)} />
            <StatCard label={t("score.missedPayment")} value={String(late)} accent="gold" />
            <StatCard label={t("ledger.total")} value={String(payments.length)} accent="neutral" />
          </div>
          <section className="executive-card p-5">
            <h2 className="font-display text-sm font-bold text-ink">{t("score.pillars")}</h2>
            <ul className="mt-4 space-y-3 text-xs">
              {[
                [t("score.pillar1"), t("score.pillar1Desc"), "70 / 100"],
                [t("score.pillar2"), t("score.pillar2Desc"), "20 / 100"],
                [t("score.pillar3"), t("score.pillar3Desc"), "10 / 100"],
              ].map(([title, desc, weight]) => (
                <li key={title} className="rounded-xl border border-line bg-surface-muted/50 p-3.5">
                  <div className="flex justify-between gap-2 font-semibold text-ink">
                    <span>{title}</span>
                    <span className="font-mono text-emerald-trust">{weight}</span>
                  </div>
                  <p className="mt-1 text-ink-muted">{desc}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <section className="executive-card mt-5 p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-champagne" />
          <h2 className="font-display text-base font-bold text-ink">{t("score.disputeTitle")}</h2>
        </div>
        <p className="mt-1 text-xs text-ink-muted">{t("score.disputeDesc")} · {t("score.disputeSuccessBody")}</p>
        <form onSubmit={(e) => { e.preventDefault(); void dispute(); }} className="mt-4 space-y-3">
          <div>
            <label htmlFor="dispute-reason" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {t("score.disputeReason")}
            </label>
            <select
              id="dispute-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-ink focus:border-emerald-trust focus:outline-none"
            >
              <option>{t("score.reasonPayment")}</option>
              <option>{t("score.reasonLate")}</option>
              <option>{t("score.reasonIdentity")}</option>
              <option>{t("score.reasonOther")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="dispute-details" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {t("score.disputeDetails")}
            </label>
            <textarea
              id="dispute-details"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={t("score.disputeEvidence")}
              className="w-full rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-ink focus:border-emerald-trust focus:outline-none"
            />
          </div>
          {notice && <p className="text-xs font-semibold text-emerald-trust">{notice}</p>}
          <button
            type="submit"
            disabled={busy || !details.trim()}
            className="inline-flex items-center rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {t("score.disputeSubmit")}
          </button>
        </form>
      </section>

      {!payments.length && (
        <div className="mt-5">
          <EmptyState
            title={t("empty.payments")}
            body={t("empty.paymentsBody")}
            action={<Link href="/tenant/pay" className="inline-flex rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">{t("countdown.payNow")}</Link>}
          />
        </div>
      )}
    </div>
  );
}
