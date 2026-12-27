"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, Moon, Sun, X } from "lucide-react";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { LanguagePills } from "@/components/LanguagePills";
import { BellIcon, ConsentKeyIcon, VerifiedSealIcon } from "@/components/Icons";
import { useAppContext } from "@/context/AppContext";
import { LANGUAGES } from "@/lib/i18n";
import { getNavForRole, type NavItem } from "@/lib/navigation";
import { getDemoAlerts, type DemoAlert } from "@/lib/store";
import type { Role } from "@/lib/demo-data";

interface AppShellProps {
  children: ReactNode;
}

function isActive(pathname: string, item: NavItem) {
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const { t, role, activeUser, theme, toggleTheme, language, dataSource, isLoadingUsers } =
    useAppContext();
  const effectiveRole: Role = pathname.startsWith("/tenant")
    ? "tenant"
    : pathname.startsWith("/owner") ||
        pathname.startsWith("/lease-screening") ||
        pathname.startsWith("/checklist")
      ? "owner"
      : pathname.startsWith("/bank")
        ? "bank"
        : role;
  const nav = getNavForRole(effectiveRole);
  const [bellOpen, setBellOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [liveAlerts, setLiveAlerts] = useState<DemoAlert[]>([]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setLiveAlerts(getDemoAlerts().slice(0, 2));
    });
    return () => {
      active = false;
    };
  }, [pathname]);

  const roleBadge =
    role === "tenant"
      ? t("demo.role.tenant")
      : role === "owner"
        ? t("demo.role.owner")
        : t("demo.role.bank");

  const notifications = [
    {
      title:
        role === "bank"
          ? "Verified report ready"
          : role === "owner"
            ? "New applicant screened"
            : "Inyemezabwishyu yemejwe",
      detail:
        role === "bank"
          ? "Credit assessment reference #INZ-2419"
          : role === "owner"
            ? "Trust score 968 · Kacyiru unit"
            : "Monthly ledger updated · RWF 450,000",
      time: "09:24",
    },
    {
      title: t("brand.compliance"),
      detail: "Consent audit log synced",
      time: "08:10",
    },
  ];

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Persistent 260px desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 flex-col border-r border-obsidian/80 bg-obsidian text-[#F8FAFC] lg:flex">
        <div className="border-b border-white/10 px-5 py-6">
          <Link href="/" className="inline-block" aria-label="INZUTRUST LTD home">
            <InzuTrustLogo tone="light" size="md" />
          </Link>
          <p className="mt-3 text-xs leading-relaxed text-slate-400">
            {t("brand.tagline")}
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#D97706]/40 bg-[#D97706]/15 px-2.5 py-0.5 font-mono text-[0.6rem] font-semibold uppercase tracking-wider text-[#FCD34D]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
            {t("shell.moduleBadge")}
          </span>
        </div>

        <nav aria-label={t("shell.navigation")} className="flex-1 space-y-1.5 overflow-y-auto px-3 py-5">
          <p className="px-3 pb-2 font-mono text-[0.65rem] uppercase tracking-[0.2em] text-slate-500">
            {t("shell.navigation")}
          </p>
          {nav.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#0D9488]/20 text-white ring-1 ring-[#0D9488]/50"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    active ? "bg-[#0D9488] text-white" : "bg-white/5 text-slate-300 group-hover:text-white"
                  }`}
                >
                  <Icon size={19} className={active ? "text-white" : undefined} />
                </span>
                <span className="truncate">{t(item.labelKey)}</span>
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#D97706]" />}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 px-4 py-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-3">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold text-white"
              style={{ backgroundColor: activeUser.accent }}
            >
              {activeUser.initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{activeUser.full_name}</p>
              <p className="truncate text-[0.68rem] text-slate-400">
                {t(activeUser.labelKey)} · {roleBadge}
              </p>
            </div>
            <VerifiedSealIcon size={18} className="text-[#0D9488]" />
          </div>
          <p className="mt-4 border-t border-white/10 pt-3 text-[0.66rem] leading-relaxed text-slate-400">
            {t("brand.footer")}
          </p>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact mobile top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-line bg-surface/95 px-4 backdrop-blur-sm lg:hidden">
          <Link href="/" aria-label="INZUTRUST LTD home">
            <InzuTrustLogo tone="auto" size="sm" />
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setLangOpen((v) => !v);
                setBellOpen(false);
              }}
              aria-label={t("lang.label")}
              aria-expanded={langOpen}
              className="flex h-9 items-center gap-1 rounded-lg border border-line bg-canvas px-2 text-xs font-semibold text-ink"
            >
              <Globe className="h-3.5 w-3.5 text-emerald-trust" />
              {LANGUAGES.find((l) => l.code === language)?.short}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t("prefs.theme")}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-canvas text-ink"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-champagne" />
              ) : (
                <Moon className="h-4 w-4 text-obsidian" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setBellOpen((v) => !v);
                setLangOpen(false);
              }}
              aria-label={t("shell.notifications")}
              aria-expanded={bellOpen}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-canvas text-ink"
            >
              <BellIcon size={18} />
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-champagne" />
            </button>
          </div>

          {langOpen && (
            <div className="executive-card absolute top-14 right-3 z-40 w-56 p-3">
              <div className="mb-2 flex items-center justify-between px-1">
                <p className="text-xs font-semibold text-ink-muted">{t("lang.label")}</p>
                <button type="button" onClick={() => setLangOpen(false)} aria-label={t("common.close")}>
                  <X className="h-3.5 w-3.5 text-ink-muted" />
                </button>
              </div>
              <LanguagePills compact className="flex-col" />
            </div>
          )}
          {bellOpen && (
            <div className="executive-card absolute top-14 right-3 z-40 w-72 p-3">
              <div className="mb-2 flex items-center justify-between px-1">
                <p className="text-xs font-semibold text-ink">{t("shell.notifications")}</p>
                <button type="button" onClick={() => setBellOpen(false)} aria-label={t("common.close")}>
                  <X className="h-3.5 w-3.5 text-ink-muted" />
                </button>
              </div>
              {liveAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="mb-1.5 rounded-lg border border-champagne/40 bg-gold-soft/50 p-2.5"
                >
                  <p className="text-xs font-semibold text-champagne">{alert.title}</p>
                  <p className="text-[0.7rem] text-ink-muted">{alert.detail}</p>
                </div>
              ))}
              {notifications.map((n) => (
                <div key={n.title} className="rounded-lg bg-surface-muted p-2.5">
                  <p className="text-xs font-semibold text-ink">{n.title}</p>
                  <p className="text-[0.7rem] text-ink-muted">{n.detail}</p>
                </div>
              ))}
              <Link
                href="/notifications"
                onClick={() => setBellOpen(false)}
                className="mt-2 block rounded-lg border border-emerald-trust/40 bg-accent-soft/40 py-2 text-center text-[0.7rem] font-semibold text-emerald-trust"
              >
                {t("nav.notifications")} →
              </Link>
            </div>
          )}
        </header>

        <main className="flex flex-1 flex-col px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8 lg:pb-6">
          <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col">{children}</div>
          <div className="mx-auto mt-8 flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-line pt-4 pr-2 text-[0.68rem] text-ink-muted lg:pr-52">
            <span className="inline-flex items-center gap-1.5">
              <ConsentKeyIcon size={14} />
              {t("brand.footer")}
            </span>
            <span className="font-mono uppercase tracking-wider">
              {isLoadingUsers
                ? t("common.syncing")
                : dataSource === "supabase"
                  ? t("common.online")
                  : t("common.offline")}
            </span>
          </div>
        </main>
      </div>

      {/* Fixed mobile bottom navigation */}
      <nav
        aria-label={t("shell.navigation")}
        className="fixed right-0 bottom-0 left-0 z-30 flex items-stretch justify-around border-t border-line bg-surface/95 px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden"
      >
        {nav.map((item) => {
          const Icon = item.icon;
          const active = isActive(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-1 text-center ${
                active ? "text-emerald-trust" : "text-ink-muted"
              }`}
            >
              <Icon size={20} />
              <span className="w-full truncate text-[0.6rem] font-semibold leading-tight">
                {t(item.labelKey).split(" & ")[0]}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export default AppShell;
