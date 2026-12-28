"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, BellRing, Clock3, ShieldCheck } from "lucide-react";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { apiFetch } from "@/lib/auth";
import { getDueCountdown, fetchRows, type LeaseRow, type SupportTicketRow } from "@/lib/data";

interface NotificationDoc {
  id: string;
  title: string;
  body: string;
  status: string;
  type?: string;
  href?: string;
  created_at: string;
}

interface LiveAlert {
  id: string;
  title: string;
  body: string;
  tone: "late" | "grace" | "info";
  href: string;
  when?: string;
}

export default function NotificationsPage() {
  const { t, activeUser, role } = useAppContext();
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.all([
      apiFetch<{ notifications: NotificationDoc[] }>("/api/notifications"),
      apiFetch<{ leases: LeaseRow[] }>("/api/leases"),
      fetchRows<SupportTicketRow>("support_tickets", {
        eq: { user_id: activeUser.id },
        order: ["created_at", { ascending: false }],
        limit: 50,
      }),
    ]).then(([notifRes, leaseRes, ticketRes]) => {
      if (!active) return;
      setNotifications(notifRes.notifications);
      setLeases(leaseRes.leases);
      setTickets(ticketRes.rows.filter((tk) => !tk.subject?.startsWith("SYS:") && tk.user_id === activeUser.id));
      setError(ticketRes.error);
      setLoading(false);
      // Mark notifications read after displaying current unread state.
      void apiFetch("/api/notifications", { method: "POST", body: JSON.stringify({}) }).catch(() => undefined);
    }).catch((e) => {
      if (!active) return;
      setError(e instanceof Error ? e.message : "Could not load notifications.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [activeUser]);

  const targetHref = role === "owner" ? "/owner" : "/tenant/pay";
  const alerts: LiveAlert[] = [
    ...notifications.map((n) => ({
      id: `notif-${n.id}`,
      title: n.title,
      body: `${n.body} (${String(n.status).toUpperCase()})`,
      tone: (n.type === "payment_rejected" ? "late" : n.type?.includes("payment") ? "grace" : "info") as LiveAlert["tone"],
      href: n.href && n.href.startsWith("/") ? n.href : "/notifications",
      when: n.created_at,
    })),
    ...leases.flatMap((lease) => {
      const state = getDueCountdown(lease);
      if (state.phase !== "overdue") return [];
      return [{
        id: `due-${lease.id}`,
        title: t("notify.overdueTitle"),
        body: `${lease.lease_ref} · ${t("notify.overdueDetail")} (${state.daysOverdue}d past due date)`,
        tone: "late" as const,
        href: targetHref,
      }];
    }),
    ...tickets.map((tk) => ({
      id: `tk-${tk.id}`,
      title: `Help Desk: ${tk.subject}`,
      body: `${tk.ticket_code} · ${tk.category} · ${tk.status} · ${tk.created_at.slice(0, 10)}`,
      tone: "info" as const,
      href: "/settings",
      when: tk.created_at,
    })),
  ];

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("notify.eyebrow")} title={t("notify.title")} subtitle={t("notify.subtitle")} />
      {error && <ErrorBanner message={error} title="Notice" />}
      <GraceCountdownBanner lease={leases.find((l) => l.status === "active") ?? leases[0] ?? null} />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("notify.liveAlerts")} value={String(alerts.length)} />
        <StatCard label="Unread notifications" value={String(notifications.filter((n) => n.status === "unread").length)} accent="gold" />
        <StatCard label={t("settings.tickets")} value={String(tickets.length)} accent="neutral" />
      </div>

      {loading ? (
        <p className="mt-5 text-sm text-ink-muted">{t("common.loading")}…</p>
      ) : !alerts.length ? (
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
                Open
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
