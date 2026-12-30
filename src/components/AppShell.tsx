"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Database, Globe, LogOut, Moon, Sun, X } from "lucide-react";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { LanguagePills } from "@/components/LanguagePills";
import { BellIcon, ConsentKeyIcon, VerifiedSealIcon } from "@/components/Icons";
import { useAppContext } from "@/context/AppContext";
import { localizeNotification } from "@/lib/notification-i18n";
import { apiFetch, readSession } from "@/lib/auth";
import { userRole } from "@/lib/data";
import { LANGUAGES, tierTranslationKey } from "@/lib/i18n";
import { getDefaultHref, getNavForRole, type NavItem } from "@/lib/navigation";

interface AppShellProps {
  children: ReactNode;
}

function isActive(pathname: string, item: NavItem) {
  return pathname === item.href || (item.href !== "/tenant" && item.href !== "/owner" && pathname.startsWith(`${item.href}/`)) || ((item.href === "/tenant" || item.href === "/owner") && pathname.startsWith(`${item.href}/`));
}

interface BellNotification {
  id: string;
  title: string;
  body: string;
  status: string;
  title_key?: Parameters<typeof localizeNotification>[0]["title_key"];
  body_key?: Parameters<typeof localizeNotification>[0]["body_key"];
  vars?: Record<string, string>;
  href?: string;
  created_at: string;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    t, role, activeUser, activeScore, theme, toggleTheme, language, dataSource,
    isLoadingUsers, logout,
  } = useAppContext();

  const effectiveRole = role === "owner" || role === "super_admin" || role === "developer" ? role : role === "bank" ? "owner" : "tenant";
  const allNav = getNavForRole(effectiveRole);
  const [bankPortalEnabled, setBankPortalEnabled] = useState(true);
  useEffect(() => {
    let active = true;
    void apiFetch<{ bank_integrity_portal?: boolean }>("/api/system/flags")
      .then((res) => { if (active) setBankPortalEnabled(res.bank_integrity_portal !== false); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);
  const nav = bankPortalEnabled ? allNav : allNav.filter((item) => item.href !== "/bank");
  const [bellOpen, setBellOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [alerts, setAlerts] = useState<BellNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    if (!activeUser) {
      return;
    }
    void apiFetch<{ notifications: BellNotification[]; unreadCount: number }>("/api/notifications")
      .then((res) => {
        if (!active) return;
        setAlerts(res.notifications.slice(0, 4));
        setUnreadCount(res.unreadCount);
      })
      .catch(() => {
        if (active) {
          setAlerts([]);
          setUnreadCount(0);
        }
      });
    return () => { active = false; };
  }, [pathname, activeUser]);

  useEffect(() => {
    if (isLoadingUsers) return;
    if (!activeUser) {
      const hasToken = Boolean(readSession());
      if (!hasToken) {
        if (pathname.startsWith("/admin")) {
          router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
        } else {
          router.replace(`/kyc?mode=login&next=${encodeURIComponent(pathname)}`);
        }
      }
      return;
    }
    // Role-based access control on routes (server APIs enforce the same rules).
    if (effectiveRole === "tenant" && (
      pathname.startsWith("/owner") || pathname.startsWith("/lease-screening") ||
      pathname.startsWith("/bank") || pathname.startsWith("/admin") || pathname.startsWith("/dev")
    )) {
      router.replace(getDefaultHref("tenant"));
    } else if (effectiveRole === "owner" && (pathname.startsWith("/tenant") || pathname.startsWith("/admin") || pathname.startsWith("/dev"))) {
      router.replace(getDefaultHref("owner"));
    } else if (effectiveRole === "super_admin" && (pathname.startsWith("/tenant") || pathname.startsWith("/owner") || pathname.startsWith("/lease-screening") || pathname.startsWith("/bank"))) {
      router.replace(getDefaultHref("super_admin"));
    } else if (effectiveRole === "developer" && (pathname.startsWith("/tenant") || pathname.startsWith("/owner") || pathname.startsWith("/lease-screening") || pathname.startsWith("/bank"))) {
      router.replace(getDefaultHref("developer"));
    }
  }, [activeUser, effectiveRole, isLoadingUsers, pathname, router]);

  const toggleBell = () => {
    const next = !bellOpen;
    setBellOpen(next);
    setLangOpen(false);
    if (next && unreadCount > 0 && activeUser) {
      void apiFetch("/api/notifications", { method: "POST", body: JSON.stringify({}) })
        .then(() => setUnreadCount(0))
        .catch(() => undefined);
    }
  };

  const shellUser = activeUser;

  if (!shellUser) {
    if (isLoadingUsers || readSession()) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-canvas px-4 text-ink">
          <p className="text-sm font-semibold text-ink-muted">{t("ui.shell.verifyingSession")}</p>
        </div>
      );
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 text-ink">
        <div className="executive-card max-w-md p-8 text-center">
          <h1 className="font-display text-xl font-bold">{t("auth.gateTitle")}</h1>
          <p className="mt-2 text-sm text-ink-muted">{t("auth.gateBody")}</p>
          <Link
            href="/kyc?mode=login"
            className="mt-5 inline-flex rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white"
          >
            {t("auth.gateCta")}
          </Link>
        </div>
      </div>
    );
  }

  const initials = shellUser.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  const roleBadge = effectiveRole === "super_admin"
    ? t("ui.shell.roleSuperAdmin")
    : effectiveRole === "developer"
      ? t("ui.shell.roleDeveloper")
      : userRole(shellUser) === "tenant" ? t("ui.shell.roleTenant") : t("ui.shell.roleOwner");
  const scoreLabel = activeScore
    ? `${Math.round(Number(activeScore.total_score))}/100 · ${t(tierTranslationKey(activeScore.tier, userRole(shellUser) === "owner"))}`
    : roleBadge;

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Persistent 260px desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 flex-col border-r border-obsidian/80 bg-obsidian text-[#F8FAFC] lg:flex">
        <div className="border-b border-white/10 px-5 py-6">
          <Link href="/" className="inline-block" aria-label={t("ui.shell.homeAria")}>
            <InzuTrustLogo tone="light" size="md" />
          </Link>
          <p className="mt-3 text-xs leading-relaxed text-slate-400">{t("brand.tagline")}</p>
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
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  active ? "bg-[#0D9488] text-white" : "bg-white/5 text-slate-300 group-hover:text-white"
                }`}>
                  <Icon size={19} className={active ? "text-white" : undefined} />
                </span>
                <span className="truncate">{t(item.labelKey)}</span>
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#D97706]" />}
              </Link>
            );
          })}
          <Link
            href="/verify"
            className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/5 hover:text-white"
          >
            <VerifiedSealIcon size={16} />
            {t("ui.shell.publicQr")}
          </Link>
        </nav>

        <div className="border-t border-white/10 px-4 py-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0D9488] font-display text-xs font-bold text-white">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{shellUser.full_name}</p>
              <p className="truncate text-[0.68rem] text-slate-400">{scoreLabel}</p>
            </div>
            <VerifiedSealIcon size={18} className="text-[#0D9488]" />
          </div>
          <button
            type="button"
            onClick={() => { logout(); router.push("/"); }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t("auth.signOut")}
          </button>
          <p className="mt-3 border-t border-white/10 pt-3 text-[0.66rem] leading-relaxed text-slate-400">
            {t("brand.footer")}
          </p>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-line bg-surface/95 px-4 backdrop-blur-sm lg:hidden">
          <Link href="/" aria-label={t("ui.shell.homeAria")}>
            <InzuTrustLogo tone="auto" size="sm" />
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => { setLangOpen((v) => !v); setBellOpen(false); }}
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
              {theme === "dark" ? <Sun className="h-4 w-4 text-champagne" /> : <Moon className="h-4 w-4 text-obsidian" />}
            </button>
            <button
              type="button"
              onClick={toggleBell}
              aria-label={t("shell.notifications")}
              aria-expanded={bellOpen}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-canvas text-ink"
            >
              <BellIcon size={18} />
              {unreadCount > 0 && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-red-500 ring-1 ring-surface" />}
            </button>
            <button
              type="button"
              onClick={() => { logout(); router.push("/"); }}
              aria-label={t("auth.signOut")}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-canvas text-ink"
            >
              <LogOut className="h-4 w-4" />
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
              {alerts.length ? (
                alerts.map((a) => (
                  <Link
                    key={a.id}
                    href={a.href || "/notifications"}
                    onClick={() => setBellOpen(false)}
                    className="mb-1.5 block rounded-lg border border-line bg-surface-muted/60 p-2.5 text-xs hover:border-emerald-trust/40"
                  >
                    <p className="font-semibold text-ink">{localizeNotification(a, language).title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[0.7rem] text-ink-muted">{localizeNotification(a, language).body}</p>
                  </Link>
                ))
              ) : (
                <p className="rounded-lg bg-surface-muted p-2.5 text-xs text-ink-muted">{t("empty.alerts")}</p>
              )}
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
            <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider">
              <Database className="h-3 w-3" />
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
              className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg px-0.5 py-1 text-center ${
                active ? "text-emerald-trust" : "text-ink-muted"
              }`}
            >
              <Icon size={19} />
              <span className="w-full truncate text-[0.55rem] font-semibold leading-tight">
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
