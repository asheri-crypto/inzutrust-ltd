"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Database,
  HardDrive,
  Sparkles,
} from "lucide-react";
import {
  ConsentKeyIcon,
  ReceiptSealIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { OwnerInvitePanel } from "@/components/OwnerInvitePanel";
import { useAppContext } from "@/context/AppContext";
import { getNavForRole } from "@/lib/navigation";

interface DashboardViewProps {
  section: string;
}

export function DashboardView({ section }: DashboardViewProps) {
  const { t, activeUser, role, dataSource, kycVerified } = useAppContext();
  const nav = getNavForRole(role);
  const current = nav.find((item) => item.href.endsWith(`/${section}`)) ?? nav[0];
  const CurrentIcon = current.icon;
  const others = nav.filter((item) => item.href !== current.href);

  const roleBadge =
    role === "tenant"
      ? t("demo.role.tenant")
      : role === "owner"
        ? t("demo.role.owner")
        : t("demo.role.bank");

  const thirdKpi =
    activeUser.monthly_amount_rwf > 0
      ? `RWF ${Math.round(activeUser.monthly_amount_rwf / 1000)}k`
      : "100%";
  const thirdKpiLabel =
    activeUser.monthly_amount_rwf > 0 ? t("dash.nextDue") : t("dash.consentStatus");

  return (
    <div className="flex flex-1 flex-col">
      {/* Executive header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.2em] text-emerald-trust">
            {t("dash.greeting")}, {activeUser.full_name}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <CurrentIcon size={22} />
            </span>
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl">
              {t(current.labelKey)}
            </h1>
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            {t(activeUser.labelKey)} · {roleBadge} · {activeUser.district}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted">
          {dataSource === "supabase" ? (
            <Database className="h-3.5 w-3.5 text-emerald-trust" />
          ) : (
            <HardDrive className="h-3.5 w-3.5 text-champagne" />
          )}
          {dataSource === "supabase" ? t("common.online") : t("common.offline")}
        </span>
      </div>

      {/* KPI row — 40px–48px figures */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="executive-card p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            {t("dash.trustScore")}
          </p>
          <p className="kpi-number mt-3 text-emerald-trust">{activeUser.score}</p>
          <span className="mt-3 inline-flex rounded-full bg-gold-soft px-2.5 py-1 font-mono text-[0.68rem] font-semibold text-champagne">
            {activeUser.tier}
          </span>
        </div>
        <div className="executive-card p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            {t("dash.paymentStreak")}
          </p>
          <p className="kpi-number mt-3 text-ink">{activeUser.streak_months}</p>
          <span className="mt-3 inline-flex rounded-full bg-accent-soft/70 px-2.5 py-1 text-[0.68rem] font-semibold text-emerald-trust">
            {t("dash.months")}
          </span>
        </div>
        <div className="executive-card p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            {thirdKpiLabel}
          </p>
          <p className="kpi-number mt-3 text-champagne">{thirdKpi}</p>
          <span className="mt-3 inline-flex rounded-full bg-surface-muted px-2.5 py-1 text-[0.68rem] font-semibold text-ink-muted">
            RWF · Kigali
          </span>
        </div>
      </div>

      {/* Main balanced content */}
      <div className="grid flex-1 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="executive-card flex flex-col p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="card-heading text-ink">{t("dash.moduleTitle")}</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-trust/30 bg-accent-soft/50 px-3 py-1 text-xs font-semibold text-emerald-trust">
              <Sparkles className="h-3.5 w-3.5" />
              {t("shell.moduleBadge")}
            </span>
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
            {t("dash.moduleDesc")}
          </p>

          <div className="mt-7 flex-1">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">
              {t("dash.quickActions")}
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {others.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex items-center gap-3 rounded-xl border border-line bg-canvas p-4 transition-colors hover:border-emerald-trust/60"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-emerald-trust">
                      <Icon size={17} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                      {t(item.labelKey)}
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted group-hover:text-emerald-trust" />
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="mt-7 border-t border-line pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">
              {t("dash.recentActivity")}
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm text-ink-muted">
              <li className="flex items-center gap-2.5">
                <ReceiptSealIcon size={17} className="shrink-0" />
                <span>
                  {t("dash.verifiedIdentity")} · {activeUser.tin}
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <ConsentKeyIcon size={17} className="shrink-0" />
                <span>{t("dash.consentStatus")}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <VerifiedSealIcon size={17} className="shrink-0" />
                <span>{t("shell.moduleReady")} · {t("shell.moduleBadge")}</span>
              </li>
            </ul>
          </div>
        </section>

        <aside className="flex flex-col gap-5">
          <div className="executive-card flex flex-1 flex-col p-6">
            <span
              className="flex h-12 w-12 items-center justify-center rounded-2xl font-display text-base font-bold text-white"
              style={{ backgroundColor: activeUser.accent }}
            >
              {activeUser.initials}
            </span>
            <h2 className="mt-4 font-display text-lg font-bold text-ink">
              {activeUser.full_name}
            </h2>
            <p className="text-xs text-ink-muted">{t(activeUser.labelKey)}</p>

            <dl className="mt-5 space-y-3 border-t border-line pt-4 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">{t("kyc.tin")}</dt>
                <dd className="font-mono font-semibold text-ink">{activeUser.tin}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">{t("kyc.district")}</dt>
                <dd className="font-semibold text-ink">{activeUser.district}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">{t("dash.verifiedIdentity")}</dt>
                <dd className="font-semibold text-emerald-trust">
                  {kycVerified || activeUser.kyc_status === "verified"
                    ? t("common.verified")
                    : t("common.pending")}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">{t("dash.moduleNote")}</dt>
                <dd className="font-mono font-semibold text-champagne">S2</dd>
              </div>
            </dl>

            <div className="mt-auto rounded-xl bg-surface-muted/70 p-4 pt-4 text-[0.7rem] leading-relaxed text-ink-muted">
              {t("brand.compliance")}
            </div>
          </div>
        </aside>
      </div>

      {section === "screen-leases" && <OwnerInvitePanel />}
    </div>
  );
}
