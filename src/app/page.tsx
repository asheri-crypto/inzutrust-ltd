"use client";

import { useRouter } from "next/navigation";
import {
  ArrowRight,
  HardDrive,
  Database,
  Moon,
  Sun,
} from "lucide-react";
import {
  ComplianceIcon,
  OwnerBuildingIcon,
  PassportIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { ImigongoWatermark } from "@/components/ImigongoWatermark";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { LanguagePills } from "@/components/LanguagePills";
import { useAppContext } from "@/context/AppContext";
import { DEFAULT_DEMO_USER_ID, DEMO_USERS } from "@/lib/demo-data";

export default function GatewayPage() {
  const router = useRouter();
  const { t, theme, toggleTheme, dataSource, setActiveUserId, activeUser } = useAppContext();

  const chooseRole = (role: "tenant" | "owner") => {
    if (role === "owner" && activeUser.role !== "owner") {
      setActiveUserId("usr_pn_004");
    } else if (role === "tenant" && activeUser.role !== "tenant") {
      setActiveUserId(DEFAULT_DEMO_USER_ID);
    }
    router.push(`/kyc?role=${role}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas lg:flex-row">
      {/* Executive brand panel */}
      <section className="relative flex flex-1 flex-col overflow-hidden bg-obsidian px-6 py-8 text-[#F8FAFC] sm:px-10 lg:min-h-screen lg:w-[47%] lg:flex-none lg:px-12 lg:py-10">
        <ImigongoWatermark className="absolute -top-10 -right-16 h-80 w-80 text-champagne opacity-40 lg:h-[28rem] lg:w-[28rem]" />
        <div
          className="decorative pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-emerald-trust/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <InzuTrustLogo tone="light" size="lg" />
          <span className="rounded-full border border-emerald-trust/40 bg-emerald-trust/15 px-3 py-1 font-mono text-[0.65rem] uppercase tracking-[0.18em] text-emerald-300">
            Kigali · RW
          </span>
        </div>

        <div className="relative z-10 my-10 flex flex-1 flex-col justify-center lg:my-12">
          <span className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-champagne/40 bg-champagne/10 px-3 py-1 text-xs font-medium text-amber-300">
            <VerifiedSealIcon size={15} />
            {t("brand.welcome")} · {t("gateway.eyebrow")}
          </span>
          <h1 className="font-display text-[2.25rem] leading-[1.12] font-extrabold tracking-[-0.035em] text-[#F8FAFC] sm:text-[2.75rem] lg:text-[3rem]">
            {t("gateway.title")}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
            {t("gateway.subtitle")}
          </p>

          <ul className="mt-8 space-y-3">
            {[
              t("gateway.feature1"),
              t("gateway.feature2"),
              t("gateway.feature3"),
            ].map((line) => (
              <li key={line} className="flex items-center gap-3 text-sm text-slate-200">
                <ComplianceIcon size={17} className="shrink-0 text-emerald-400" />
                {line}
              </li>
            ))}
          </ul>

          <div className="mt-10 grid grid-cols-3 gap-3 border-t border-white/10 pt-7 sm:gap-6">
            {[
              { value: t("gateway.stat1Value"), label: t("gateway.stat1Label") },
              { value: t("gateway.stat2Value"), label: t("gateway.stat2Label") },
              { value: t("gateway.stat3Value"), label: t("gateway.stat3Label") },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="font-display text-2xl font-extrabold text-[#D97706] sm:text-3xl">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs leading-snug text-slate-400">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs leading-relaxed text-slate-400">
          {t("brand.compliance")}
        </p>
      </section>

      {/* Interactive gateway panel */}
      <section className="flex flex-1 flex-col px-5 py-6 sm:px-10 lg:px-12 lg:py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 lg:hidden">
            <InzuTrustLogo tone="auto" size="sm" />
          </div>
          <span className="hidden font-mono text-xs uppercase tracking-[0.16em] text-ink-muted lg:block">
            {t("gateway.eyebrow")}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink hover:border-emerald-trust/60"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5 text-champagne" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-obsidian" />
              )}
              {theme === "dark" ? t("prefs.light") : t("prefs.dark")}
            </button>
            <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 font-mono text-[0.65rem] text-ink-muted">
              {dataSource === "supabase" ? (
                <Database className="h-3 w-3 text-emerald-trust" />
              ) : (
                <HardDrive className="h-3 w-3 text-champagne" />
              )}
              {dataSource === "supabase" ? t("common.online") : t("common.offline")}
            </span>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-8 lg:py-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-trust">
              {t("lang.label")}
            </p>
            <LanguagePills className="mt-3" />
          </div>

          <div className="mt-9">
            <h2 className="card-heading text-ink">{t("gateway.choosePath")}</h2>
            <p className="mt-1.5 text-sm text-ink-muted">{t("gateway.pathHint")}</p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => chooseRole("tenant")}
                className="executive-card group flex flex-col p-6 text-left transition-all hover:-translate-y-0.5 hover:border-emerald-trust/70"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
                  <PassportIcon size={28} />
                </span>
                <span className="mt-4 inline-flex w-fit rounded-full bg-surface-muted px-2.5 py-1 text-[0.68rem] font-medium text-ink-muted">
                  {t("gateway.tenantBadge")}
                </span>
                <span className="mt-3 font-display text-xl font-bold text-ink">
                  {t("gateway.tenantTitle")}
                </span>
                <span className="mt-2 flex-1 text-sm leading-relaxed text-ink-muted">
                  {t("gateway.tenantDesc")}
                </span>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-trust">
                  {t("gateway.continueTenant")}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => chooseRole("owner")}
                className="executive-card group flex flex-col p-6 text-left transition-all hover:-translate-y-0.5 hover:border-champagne/70"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gold-soft text-champagne">
                  <OwnerBuildingIcon size={28} />
                </span>
                <span className="mt-4 inline-flex w-fit rounded-full bg-surface-muted px-2.5 py-1 text-[0.68rem] font-medium text-ink-muted">
                  {t("gateway.ownerBadge")}
                </span>
                <span className="mt-3 font-display text-xl font-bold text-ink">
                  {t("gateway.ownerTitle")}
                </span>
                <span className="mt-2 flex-1 text-sm leading-relaxed text-ink-muted">
                  {t("gateway.ownerDesc")}
                </span>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-champagne">
                  {t("gateway.continueOwner")}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </button>
            </div>

            <p className="mt-5 rounded-xl border border-line bg-surface-muted/60 px-4 py-3 text-xs leading-relaxed text-ink-muted">
              {t("gateway.bankPortal")}
            </p>
          </div>
        </div>

        <footer className="pr-2 text-[0.72rem] leading-relaxed text-ink-muted lg:pr-48">
          <p>{t("brand.footer")}</p>
          <p className="mt-1 font-mono text-[0.65rem] uppercase tracking-wider">
            {DEMO_USERS.length} Kigali demo profiles · Law N° 058/2021
          </p>
        </footer>
      </section>
    </div>
  );
}
