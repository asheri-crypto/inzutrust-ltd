"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { apiFetch } from "@/lib/auth";
import {
  fetchRows,
  helpCategoryForReason,
  insertRow,
  isPaymentVerified,
  makeCode,
  randomDigits,
  tierLabel,
  type LeaseRow,
  type PaymentRow,
  type SupportTicketRow,
} from "@/lib/data";

export default function TenantScorePage() {
  const { t, activeUser, activeScore, refresh } = useAppContext();
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [disputes, setDisputes] = useState<SupportTicketRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reason, setReason] = useState("Incorrect payment record");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  const loadDisputes = async (userId: string) => {
    const res = await fetchRows<SupportTicketRow>("support_tickets", {
      eq: { user_id: userId, category: "score_dispute" },
      order: ["created_at", { ascending: false }],
      limit: 30,
    });
    setDisputes(res.rows.filter((r) => !r.subject?.startsWith("SYS:")));
  };

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.all([
      apiFetch<{ payments: PaymentRow[] }>("/api/payments"),
      apiFetch<{ leases: LeaseRow[] }>("/api/leases"),
      fetchRows<SupportTicketRow>("support_tickets", { eq: { user_id: activeUser.id }, order: ["created_at", { ascending: false }], limit: 50 }),
    ]).then(([payRes, leaseRes, ticketRes]) => {
      if (!active) return;
      setPayments(payRes.payments);
      setLeases(leaseRes.leases);
      setDisputes(ticketRes.rows.filter((r) => r.category === "score_dispute" && !r.subject?.startsWith("SYS:")));
      refresh();
    }).catch((e) => {
      if (active) setError(e instanceof Error ? e.message : "Could not load score data.");
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUser?.id]);

  const score = Math.round(Number(activeScore?.total_score ?? 70));
  const normalized = Math.max(0, Math.min(100, score));
  const circumference = 2 * Math.PI * 54;
  const dashOffset = circumference * (1 - normalized / 100);
  const verified = payments.filter((p) => isPaymentVerified(p));
  const graceFor = (p: PaymentRow) => leases.find((l) => l.id === p.lease_id)?.grace_period_days ?? 3;
  const onTime = verified.filter((p) => (p.days_late ?? 0) <= graceFor(p)).length;
  const late = verified.filter((p) => (p.days_late ?? 0) > graceFor(p)).length;

  const dispute = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!activeUser || !details.trim()) return;
    setBusy(true);
    setError(null);
    const { error: insertError } = await insertRow<SupportTicketRow>("support_tickets", {
      user_id: activeUser.id,
      ticket_code: `${makeCode("TKT", 5)}${randomDigits(3)}`,
      category: helpCategoryForReason(`${reason} score dispute`),
      subject: `[Score dispute] ${reason}`.slice(0, 180),
      status: "open",
      description: details.trim(),
    });
    setBusy(false);
    if (insertError) { setError(insertError); return; }
    setDetails("");
    setNotice(t("score.disputeSuccess"));
    await loadDisputes(activeUser.id);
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
              <span className="font-mono text-[0.62rem] uppercase tracking-wider text-ink-muted">/ 100</span>
            </div>
          </div>
          <p className="mt-2 text-sm font-bold text-emerald-trust">{tierLabel(activeScore?.tier)}</p>
          <p className="mt-1 font-mono text-xs text-ink-muted">{t("share.pinLabel")}: {activeScore?.passport_code ?? "PENDING"}</p>
          <p className="mt-3 text-[0.7rem] text-ink-muted">Baseline score is 70/100. Only verified rent payments update your score.</p>
        </section>

        <div className="space-y-5 lg:col-span-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="On-time verified months" value={String(onTime)} />
            <StatCard label="Late past grace (verified)" value={String(late)} accent="gold" />
            <StatCard label="Verified payments" value={String(verified.length)} accent="neutral" />
          </div>
          <section className="executive-card p-5">
            <h2 className="font-display text-sm font-bold text-ink">How your 0–100 Trust Score is computed</h2>
            <ul className="mt-4 space-y-3 text-xs">
              {[
                ["Baseline trust", "Every new verified tenant starts at 70/100.", "70 pts"],
                ["On-time verified rent", "+5 points per verified payment made on or before the due date (up to 100).", "+5"],
                ["Within grace period", "+2 points when paid after the due day but inside your lease's grace window.", "+2"],
                ["Late past grace (verified)", "Deducts points proportional to days late beyond grace (10 to 30 points).", "−10 to −30"],
                ["Screenings & bank checks", "Screenings and bank checks never add bonus points — your score moves only on verified rent payments, so nobody can buy a higher score.", "0 pts"],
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
        <form onSubmit={(e) => void dispute(e)} className="mt-4 space-y-3">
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
              <option>Incorrect payment record</option>
              <option>Late payment was actually on time</option>
              <option>Unrecognized lease on my score</option>
              <option>Other score discrepancy</option>
            </select>
          </div>
          <div>
            <label htmlFor="dispute-details" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {t("score.disputeDetails")}
            </label>
            <textarea
              id="dispute-details"
              rows={3}
              required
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

        {!!disputes.length && (
          <div className="mt-5 space-y-2 border-t border-line pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Your submitted disputes ({disputes.length})</p>
            {disputes.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/40 px-3.5 py-2.5 text-xs">
                <div>
                  <p className="font-semibold text-ink">{d.subject}</p>
                  <p className="text-ink-muted">{d.ticket_code} · {d.created_at.slice(0, 10)}</p>
                </div>
                <span className="font-semibold uppercase text-emerald-trust">{d.status}</span>
              </div>
            ))}
          </div>
        )}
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
