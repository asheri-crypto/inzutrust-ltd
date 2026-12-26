"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlarmClock,
  BellIcon as BellLucide,
  CalendarClock,
  ShieldAlert,
} from "lucide-react";
import { BellIcon, ConsentKeyIcon, UssdPhoneIcon, VerifiedSealIcon } from "@/components/Icons";
import { Badge, EmptyState, PageHeader, S3 } from "@/components/Sprint3UI";
import { useAppContext } from "@/context/AppContext";
import {
  formatMoney,
  getBankChecks,
  getPassportChecks,
  getUnits,
  syncBankChecks,
  syncPassportChecks,
  syncUnits,
  type UnitRecord,
} from "@/lib/sprint3-store";
import { formatRwf, getDemoAlerts, type DemoAlert } from "@/lib/store";

interface AuditRow {
  id: string;
  checkedBy: string;
  role: "owner" | "bank";
  purpose: string;
  pinUsed: string;
  disclosed: string;
  createdAt: string;
  ref: string;
}

export default function NotificationsPage() {
  const { t, tenantUser } = useAppContext();
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [alerts, setAlerts] = useState<DemoAlert[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);

  const refresh = useCallback(() => {
    setUnits(getUnits());
    setAlerts(getDemoAlerts());
    const rows: AuditRow[] = [
      ...getPassportChecks().map((c) => ({
        id: c.id,
        checkedBy: c.owner_name,
        role: "owner" as const,
        purpose: `${t("screen.title")} · ${c.risk_level} risk`,
        pinUsed: c.consent_pin,
        disclosed: `Score ${c.trust_score}/1000 · ${t("screen.advanceMonths")}: ${c.recommended_advance_months}`,
        createdAt: c.created_at,
        ref: c.report_ref,
      })),
      ...getBankChecks().map((c) => ({
        id: c.id,
        checkedBy: `${c.institution_name} · ${c.loan_officer}`,
        role: "bank" as const,
        purpose: `${t("bank.certificateTitle")} · ${formatMoney(c.loan_amount_rwf)}`,
        pinUsed: c.consent_pin,
        disclosed: `Integrity ${c.integrity_score}/100 · ${formatMoney(c.monthly_rent_commitment_rwf)}/mo · ${c.on_time_streak_months} mo streak`,
        createdAt: c.created_at,
        ref: c.certificate_ref,
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    setAudit(rows);
  }, [t]);

  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(async () => {
      if (mounted) refresh();
      await Promise.allSettled([syncUnits(), syncPassportChecks(), syncBankChecks()]);
      if (mounted) refresh();
    });
    return () => {
      mounted = false;
    };
  }, [refresh]);

  const activeLeases = useMemo(() => units.filter((u) => u.status === "occupied").length, [units]);
  const reminders = [
    {
      key: "notify.threeDays" as const,
      title: t("notify.threeDays"),
      description: t("notify.reminder3Desc"),
      schedule: "T−3 days · 08:00 KGT",
      icon: <CalendarClock className="h-5 w-5" />,
      tone: "emerald" as const,
    },
    {
      key: "notify.dueDate" as const,
      title: t("notify.dueDate"),
      description: t("notify.reminderDueDesc"),
      schedule: "Due date · 07:00 KGT",
      icon: <BellLucide className="h-5 w-5" />,
      tone: "gold" as const,
    },
    {
      key: "notify.gracePeriod" as const,
      title: t("notify.gracePeriod"),
      description: t("notify.reminderGraceDesc"),
      schedule: "+3 days grace · 16:00 KGT",
      icon: <AlarmClock className="h-5 w-5" />,
      tone: "neutral" as const,
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow={t("notify.eyebrow")}
        title={t("notify.title")}
        subtitle={t("notify.subtitle")}
        actions={
          <>
            <Link href="/lease-screening" className={S3.btnSecondary}>
              {t("nav.screenLeases")}
            </Link>
            <Link href="/bank" className={S3.btnPrimary}>
              {t("nav.verifyApplicant")}
            </Link>
          </>
        }
      />

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-ink">{t("notify.rentReminders")}</h2>
          <Badge tone="emerald">{activeLeases} active leases · {tenantUser.full_name}</Badge>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {reminders.map((item) => (
            <div key={item.key} className="executive-card p-5">
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    item.tone === "emerald"
                      ? "bg-accent-soft text-emerald-trust"
                      : item.tone === "gold"
                        ? "bg-gold-soft text-champagne"
                        : "bg-surface-muted text-ink-muted"
                  }`}
                >
                  {item.icon}
                </span>
                <Badge tone={item.tone}>{item.schedule}</Badge>
              </div>
              <h3 className="mt-3 font-display text-sm font-bold text-ink">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{item.description}</p>
              <p className="mt-3 inline-flex items-center gap-1.5 font-mono text-[0.65rem] text-emerald-trust">
                <UssdPhoneIcon size={14} />
                SMS · *801*909#
              </p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[0.7rem] text-ink-muted">{t("notify.reminderDemo")}</p>
      </section>

      <section className="executive-card mt-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-soft text-champagne">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-ink">{t("notify.liveAlerts")}</h2>
              <p className="text-xs text-ink-muted">{t("demo4.title")}</p>
            </div>
          </div>
          <Badge tone={alerts.length > 0 ? "gold" : "neutral"}>{alerts.length} live</Badge>
        </div>

        {alerts.length === 0 ? (
          <p className="mt-3 text-xs text-ink-muted">{t("notify.noAlerts")}</p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-champagne/40 bg-gold-soft/40 px-4 py-3"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-champagne text-white">
                    <BellLucide className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-bold text-ink">{t("notify.overdueTitle")}</p>
                      <Badge tone="gold">{alert.days_late} DAYS LATE</Badge>
                      <span className="font-mono text-[0.65rem] font-semibold text-champagne">
                        {alert.score_delta > 0 ? `+${alert.score_delta}` : alert.score_delta} pts
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">{alert.detail}</p>
                    <p className="mt-1 font-mono text-[0.62rem] text-ink-muted">
                      {alert.reference} · {formatRwf(alert.amount_rwf)} ·{" "}
                      {new Date(alert.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
                <Link
                  href="/tenant/pay"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-trust/50 bg-accent-soft/40 px-3 py-1.5 text-[0.68rem] font-semibold text-emerald-trust hover:border-emerald-trust"
                >
                  {t("notify.resolveNow")} →
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="executive-card mt-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <BellIcon size={20} />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-ink">{t("notify.auditLog")}</h2>
              <p className="text-xs text-ink-muted">{t("brand.compliance")}</p>
            </div>
          </div>
          <Badge tone={audit.length > 0 ? "emerald" : "neutral"}>{audit.length} events</Badge>
        </div>

        {audit.length === 0 ? (
          <div className="mt-4">
            <EmptyState>{t("notify.noAudit")}</EmptyState>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse">
              <thead>
                <tr className="border-b border-line">
                  <th className={S3.th}>{t("notify.checkedBy")}</th>
                  <th className={S3.th}>{t("notify.purpose")}</th>
                  <th className={S3.th}>{t("notify.pinUsed")}</th>
                  <th className={S3.th}>{t("notify.disclosed")}</th>
                  <th className={S3.th}>{t("screen.checkRef")}</th>
                  <th className={S3.th}>{t("common.done")}</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((row) => (
                  <tr key={row.id} className="border-b border-line/70 last:border-0">
                    <td className={S3.td}>
                      <div className="flex items-center gap-2">
                        {row.role === "bank" ? <ConsentKeyIcon size={16} /> : <VerifiedSealIcon size={16} />}
                        <span className="font-semibold">{row.checkedBy}</span>
                      </div>
                      <p className="mt-0.5 font-mono text-[0.62rem] uppercase text-ink-muted">{row.role}</p>
                    </td>
                    <td className={S3.td}>{row.purpose}</td>
                    <td className={`${S3.td} font-mono`}>{row.pinUsed}</td>
                    <td className={S3.td}>{row.disclosed}</td>
                    <td className={`${S3.td} font-mono`}>{row.ref}</td>
                    <td className={`${S3.td} font-mono text-[0.68rem] text-ink-muted`}>
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 flex items-center gap-2 text-[0.7rem] text-ink-muted">
          <ShieldAlert className="h-3.5 w-3.5 text-champagne" />
          {t("screen.consentNotice")}
        </p>
      </section>
    </div>
  );
}
