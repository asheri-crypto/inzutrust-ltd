"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, BellRing, Clock3, ShieldCheck } from "lucide-react";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { getDueCountdown, fetchRows, type LeaseRow, type PaymentRow, type SupportTicketRow } from "@/lib/data";

interface LiveAlert {
  id: string;
  title: string;
  body: string;
  tone: "late" | "grace" | "info";
  href: string;
}

export default function NotificationsPage() {
  const { t, activeUser } = useAppContext();
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchRows<PaymentRow>("payments", { limit: 500 }),
      fetchRows<LeaseRow>("leases", { limit: 500 }),
      fetchRows<SupportTicketRow>("support_tickets", { order: ["created_at", { ascending: false }], limit: 100 }),
    ]).then(([payRes, leaseRes, ticketRes]) => {
      if (!active) return;
      setPayments(payRes.rows);
      setLeases(leaseRes.rows);
      setTickets(ticketRes.rows);
      setError(payRes.error ?? leaseRes.error ?? ticketRes.error);
    });
    return () => { active = false; };
  }, []);

  const relevantPayments = activeUser ? payments.filter((p) => p.tenant_id === activeUser.id) : payments;
  const relevantLeases = activeUser ? leases.filter((l) => l.tenant_id === activeUser.id || l.owner_id === activeUser.id) : leases;
  const relevantTickets = activeUser ? tickets.filter((tk) => tk.user_id === activeUser.id) : tickets;

  const alerts: LiveAlert[] = [
    ...relevantPayments.filter((p) => (p.days_late ?? 0) > 0 || p.status === "overdue").map((p) => ({
      id: p.id,
      title: t("notify.overdueTitle"),
      body: `${p.receipt_code} · ${p.days_late ?? 0} ${t("notify.threeDays")}`,
      tone: "late" as const,
      href: "/tenant/pay",
    })),
    ...relevantLeases.flatMap((lease) => {
      const state = getDueCountdown(lease);
      if (state.phase === "before_due" || state.phase === "overdue") return [];
      return [{
        id: `grace-${lease.id}`,
        title: t("notify.gracePeriod"),
        body: `${lease.lease_ref} · ${state.daysLeftInGrace} ${t("countdown.grace")}`,
        tone: "grace" as const,
        href: "/tenant/pay",
      }];
    }),
    ...relevantTickets.map((tk) => ({
      id: tk.id,
      title: tk.subject,
      body: `${tk.category} · ${tk.status} · ${tk.created_at.slice(0, 10)}`,
      tone: "info" as const,
      href: "/settings",
    })),
  ];

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("notify.eyebrow")} title={t("notify.title")} subtitle={t("notify.subtitle")} />
      {error && <ErrorBanner message={error} />}
      <GraceCountdownBanner lease={relevantLeases.find((l) => l.status === "active") ?? relevantLeases[0] ?? null} />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("notify.liveAlerts")} value={String(alerts.length)} />
        <StatCard label="Late payments" value={String(relevantPayments.filter((p) => (p.days_late ?? 0) > 0 || p.status === "overdue").length)} accent="gold" />
        <StatCard label={t("empty.tickets")} value={String(relevantTickets.length)} accent="neutral" />
      </div>

      {!alerts.length ? (
        <div className="mt-5">
          <EmptyState title={t("empty.alerts")} body={t("empty.alertsBody")} />
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {alerts.map((alert) => (
            <article key={alert.id} className={`executive-card flex flex-wrap items-center justify-between gap-3 p-4 ${
              alert.tone === "late" ? "border-champagne/50" : ""
            }`}>
              <div className="flex items-start gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  alert.tone === "late" ? "bg-gold-soft text-champagne" : alert.tone === "grace" ? "bg-accent-soft/60 text-emerald-trust" : "bg-surface-muted text-ink-muted"
                }`}>
                  {alert.tone === "late" ? <AlertTriangle className="h-4 w-4" /> : alert.tone === "grace" ? <Clock3 className="h-4 w-4" /> : <BellRing className="h-4 w-4" />}
                </span>
                <div>
                  <h2 className="font-display text-sm font-bold text-ink">{alert.title}</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">{alert.body}</p>
                </div>
              </div>
              <Link href={alert.href} className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-[0.68rem] font-semibold text-emerald-trust">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t("notify.resolveNow")}
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
