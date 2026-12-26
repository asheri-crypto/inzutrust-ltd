"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronUp,
  Database,
  HardDrive,
  Moon,
  RefreshCw,
  Sun,
  Type,
  X,
  ZapOff,
} from "lucide-react";
import { LinkInviteIcon, PassportIcon } from "@/components/Icons";
import { useAppContext } from "@/context/AppContext";
import { DEMO_INVITE_TOKEN } from "@/lib/store";

export function DemoModeSwitcher() {
  const {
    t,
    users,
    activeUser,
    setActiveUserId,
    dataSource,
    supabaseDegraded,
    retrySupabase,
    theme,
    toggleTheme,
    textSize,
    setTextSize,
    dataSaver,
    setDataSaver,
    setSwitcherOpen,
    switcherOpen,
  } = useAppContext();
  const [manualOpen, setManualOpen] = useState(false);
  const open = switcherOpen || manualOpen;

  const setOpen = (next: boolean) => {
    setManualOpen(next);
    setSwitcherOpen(next);
  };

  const roleLabel = (role: string) =>
    role === "tenant"
      ? t("demo.role.tenant")
      : role === "owner"
        ? t("demo.role.owner")
        : t("demo.role.bank");

  return (
    <div className="fixed right-3 bottom-20 z-50 flex flex-col items-end gap-3 md:right-5 md:bottom-5">
      {open && (
        <div className="executive-card w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden p-0">
          <div className="flex items-start justify-between gap-3 border-b border-line bg-surface-muted/70 px-5 py-4">
            <div>
              <p className="font-display text-[0.95rem] font-bold text-ink">
                {t("demo.title")}
              </p>
              <p className="text-xs text-ink-muted">{t("demo.subtitle")}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("common.close")}
              className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[min(22rem,55vh)] overflow-y-auto p-2.5">
            {users.map((user) => {
              const selected = user.id === activeUser.id;
              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => {
                    setActiveUserId(user.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    selected
                      ? "bg-accent-soft/60 ring-1 ring-emerald-trust/40"
                      : "hover:bg-surface-muted"
                  }`}
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold text-white"
                    style={{ backgroundColor: user.accent }}
                  >
                    {user.initials}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {user.full_name}
                    </span>
                    <span className="block truncate text-xs text-ink-muted">
                      {t(user.labelKey)} · {roleLabel(user.role)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-mono text-xs font-semibold text-emerald-trust">
                      {user.score}
                    </span>
                    {selected ? (
                      <Check className="h-3.5 w-3.5 text-emerald-trust" />
                    ) : (
                      <span className="text-[0.65rem] uppercase tracking-wider text-ink-muted">
                        {roleLabel(user.role).split(" ")[0]}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-line bg-surface-muted/50 px-4 py-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                {dataSource === "supabase" ? (
                  <Database className="h-3.5 w-3.5 text-emerald-trust" />
                ) : (
                  <HardDrive className="h-3.5 w-3.5 text-champagne" />
                )}
                {dataSource === "supabase" ? t("common.online") : t("common.offline")}
              </span>
              {supabaseDegraded ? (
                <button
                  type="button"
                  onClick={retrySupabase}
                  className="inline-flex items-center gap-1 rounded-md border border-champagne/50 bg-gold-soft/50 px-2 py-1 text-[0.65rem] font-semibold text-ink hover:border-champagne"
                >
                  <RefreshCw className="h-3 w-3 text-champagne" />
                  {t("common.retry")}
                </button>
              ) : (
                <span className="font-mono">{users.length} {t("demo.profiles")}</span>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-emerald-trust/50"
                >
                  {theme === "dark" ? (
                    <Sun className="h-3.5 w-3.5 text-champagne" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-obsidian" />
                  )}
                  {theme === "dark" ? t("prefs.light") : t("prefs.dark")}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTextSize(
                      textSize === "normal"
                        ? "large"
                        : textSize === "large"
                          ? "extraLarge"
                          : "normal",
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-emerald-trust/50"
                >
                  <Type className="h-3.5 w-3.5 text-emerald-trust" />
                  {t("prefs.textSize")}:{" "}
                  {t(
                    textSize === "normal"
                      ? "prefs.normal"
                      : textSize === "large"
                        ? "prefs.large"
                        : "settings.textXlarge",
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setDataSaver(!dataSaver)}
                  aria-pressed={dataSaver}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    dataSaver
                      ? "border-emerald-trust bg-emerald-trust text-white"
                      : "border-line bg-surface text-ink hover:border-emerald-trust/50"
                  }`}
                >
                  <ZapOff className="h-3.5 w-3.5" />
                  {t("prefs.dataSaver")}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link
                  href={`/invite/${DEMO_INVITE_TOKEN}`}
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-champagne/50 bg-gold-soft/50 px-2 py-2 text-[0.7rem] font-semibold text-ink hover:border-champagne"
                >
                  <LinkInviteIcon size={15} />
                  {t("shell.quickInvite")}
                </Link>
                <Link
                  href="/tenant"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-trust/50 bg-accent-soft/50 px-2 py-2 text-[0.7rem] font-semibold text-ink hover:border-emerald-trust"
                >
                  <PassportIcon size={15} />
                  {t("nav.dashboard")}
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="group flex items-center gap-2.5 rounded-full border border-line bg-surface/95 py-1.5 pr-3 pl-1.5 shadow-lg backdrop-blur-sm transition-all hover:border-emerald-trust/60"
        style={{ boxShadow: dataSaver ? "none" : undefined }}
      >
        <span
          className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold text-white"
          style={{ backgroundColor: activeUser.accent }}
        >
          {activeUser.initials}
          <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-emerald-trust" />
        </span>
        <span className="hidden text-left sm:block">
          <span className="block max-w-[10rem] truncate text-xs font-bold leading-tight text-ink">
            {activeUser.full_name}
          </span>
          <span className="block text-[0.65rem] leading-tight text-ink-muted">
            {t(activeUser.labelKey)} · {t("shell.demoAccount")}
          </span>
        </span>
        <span className="font-mono text-[0.65rem] font-semibold text-emerald-trust sm:hidden">
          DEMO
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 rotate-180 text-ink-muted transition-transform" />
        ) : (
          <ChevronUp className="h-4 w-4 text-ink-muted transition-transform" />
        )}
      </button>
    </div>
  );
}
