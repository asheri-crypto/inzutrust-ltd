"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BellRing,
  Check,
  ChevronUp,
  CreditCard,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  Link2,
  Moon,
  RefreshCw,
  Sun,
  Type,
  X,
  ZapOff,
} from "lucide-react";
import { LinkInviteIcon, PassportIcon } from "@/components/Icons";
import { useAppContext } from "@/context/AppContext";
import {
  runInviteScenario,
  runLatePaymentScenario,
  runOnTimeMomoScenario,
  type ApplyScoreDelta,
  type ScenarioResult,
} from "@/lib/demo-scenarios";
import { DEMO_INVITE_TOKEN } from "@/lib/store";
import type { TranslationKey } from "@/lib/i18n";

const CLEAN_VIEW_KEY = "inzutrust:cleanView";

const PERSONA_HREFS: Record<string, string> = {
  usr_jcm_001: "/tenant",
  usr_auw_002: "/tenant",
  usr_eh_003: "/tenant",
  usr_pn_004: "/owner",
  usr_dm_005: "/bank",
};

interface ScenarioButton {
  id: "payment" | "late" | "invite";
  labelKey: TranslationKey;
  icon: typeof CreditCard;
  tone: "emerald" | "gold" | "neutral";
}

const SCENARIOS: ScenarioButton[] = [
  {
    id: "payment",
    labelKey: "demo4.scenarioPayment",
    icon: CreditCard,
    tone: "emerald",
  },
  {
    id: "late",
    labelKey: "demo4.scenarioLate",
    icon: BellRing,
    tone: "gold",
  },
  {
    id: "invite",
    labelKey: "demo4.scenarioInvite",
    icon: Link2,
    tone: "neutral",
  },
];

export function DemoControlBar() {
  const router = useRouter();
  const {
    t,
    users,
    activeUser,
    tenantUser,
    setActiveUserId,
    applyScoreDelta,
    dataSource,
    supabaseDegraded,
    retrySupabase,
    theme,
    toggleTheme,
    textSize,
    setTextSize,
    dataSaver,
    setDataSaver,
    switcherOpen,
    setSwitcherOpen,
  } = useAppContext();

  const [manualOpen, setManualOpen] = useState(false);
  const [cleanView, setCleanView] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [status, setStatus] = useState<ScenarioResult | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active && window.localStorage.getItem(CLEAN_VIEW_KEY) === "on") {
        setCleanView(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setOpen = (next: boolean) => {
    setManualOpen(next);
    setSwitcherOpen(next);
  };

  const setClean = (next: boolean) => {
    setCleanView(next);
    try {
      window.localStorage.setItem(CLEAN_VIEW_KEY, next ? "on" : "off");
    } catch {
      // Ignore restricted storage.
    }
    if (next) setOpen(false);
  };

  const roleLabel = (role: string) =>
    role === "tenant"
      ? t("demo.role.tenant")
      : role === "owner"
        ? t("demo.role.owner")
        : t("demo.role.bank");

  const selectPersona = (id: string) => {
    setActiveUserId(id);
    setStatus(null);
    setOpen(false);
    router.push(PERSONA_HREFS[id] ?? "/tenant");
  };

  const runScenario = async (id: ScenarioButton["id"]) => {
    if (running) return;
    setRunning(id);
    setStatus(null);
    try {
      const demoTenant = activeUser.role === "tenant" ? activeUser : tenantUser;
      const scoreDelta: ApplyScoreDelta = applyScoreDelta;
      let result: ScenarioResult;
      if (id === "payment") {
        result = await runOnTimeMomoScenario(demoTenant, scoreDelta);
      } else if (id === "late") {
        result = await runLatePaymentScenario(demoTenant, scoreDelta);
      } else {
        result = runInviteScenario();
      }
      setStatus(result);
      if (result.href) router.push(result.href);
    } finally {
      setRunning(null);
    }
  };

  const open = !cleanView && (switcherOpen || manualOpen);

  if (cleanView) {
    return (
      <div className="fixed right-3 bottom-20 z-50 md:right-5 md:bottom-5">
        <button
          type="button"
          onClick={() => {
            setClean(false);
            setOpen(true);
          }}
          aria-label={t("demo4.showControls")}
          title={t("demo4.showControls")}
          className="glass-panel inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-xs font-semibold text-ink transition-opacity hover:opacity-100"
        >
          <Eye className="h-4 w-4 text-emerald-trust" />
          <span className="hidden sm:inline">{t("demo4.showControls")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed right-3 bottom-20 z-50 flex flex-col items-end gap-3 md:right-5 md:bottom-5">
      {open && (
        <section
          aria-label={t("demo4.title")}
          className="glass-panel flex max-h-[calc(100vh-9rem)] w-[min(25rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl md:max-h-[calc(100vh-8rem)]"
        >
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line/80 px-4 py-3.5">
            <div className="min-w-0">
              <p className="font-mono text-[0.6rem] font-bold uppercase tracking-[0.2em] text-emerald-trust">
                {t("demo4.title")}
              </p>
              <h2 className="font-display text-sm font-extrabold text-ink">
                {t("demo4.panelTitle")}
              </h2>
              <p className="text-[0.68rem] text-ink-muted">{t("demo4.panelSubtitle")}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setClean(true)}
                title={t("demo4.hideClean")}
                aria-label={t("demo4.hideClean")}
                className="inline-flex items-center gap-1 rounded-lg border border-line/80 bg-surface/70 px-2 py-1.5 text-[0.65rem] font-semibold text-ink-muted hover:border-champagne/60 hover:text-ink"
              >
                <EyeOff className="h-3.5 w-3.5 text-champagne" />
                <span className="hidden sm:inline">{t("demo4.hideClean")}</span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("common.close")}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface/80 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3">
            <p className="mb-2 px-1 font-mono text-[0.6rem] font-bold uppercase tracking-[0.18em] text-ink-muted">
              {t("demo4.personas")}
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {users.map((user) => {
                const selected = user.id === activeUser.id;
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => selectPersona(user.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      selected
                        ? "border-emerald-trust/50 bg-accent-soft/60"
                        : "border-line/60 bg-surface/50 hover:border-emerald-trust/40 hover:bg-surface/90"
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-[0.68rem] font-bold text-white"
                      style={{ backgroundColor: user.accent }}
                    >
                      {user.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-ink">
                        {user.full_name}
                      </span>
                      <span className="block truncate text-[0.64rem] text-ink-muted">
                        {t(user.labelKey)} · {roleLabel(user.role)}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="font-mono text-[0.68rem] font-bold text-emerald-trust">
                        {user.score}
                      </span>
                      {selected ? (
                        <Check className="h-3.5 w-3.5 text-emerald-trust" />
                      ) : (
                        <span className="font-mono text-[0.56rem] uppercase tracking-wider text-ink-muted">
                          {PERSONA_HREFS[user.id] ?? "/tenant"}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="mt-4 mb-2 px-1 font-mono text-[0.6rem] font-bold uppercase tracking-[0.18em] text-ink-muted">
              {t("demo4.scenarios")}
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {SCENARIOS.map((scenario) => {
                const Icon = scenario.icon;
                const isRunning = running === scenario.id;
                return (
                  <button
                    key={scenario.id}
                    type="button"
                    disabled={Boolean(running)}
                    onClick={() => void runScenario(scenario.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors disabled:opacity-60 ${
                      scenario.tone === "emerald"
                        ? "border-emerald-trust/40 bg-accent-soft/40 text-ink hover:border-emerald-trust hover:bg-accent-soft/70"
                        : scenario.tone === "gold"
                          ? "border-champagne/40 bg-gold-soft/40 text-ink hover:border-champagne hover:bg-gold-soft/70"
                          : "border-line bg-surface/70 text-ink hover:border-champagne/60"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        scenario.tone === "emerald"
                          ? "text-emerald-trust"
                          : "text-champagne"
                      }`}
                    />
                    <span className="flex-1 leading-snug">
                      {isRunning ? t("demo4.running") : t(scenario.labelKey)}
                    </span>
                  </button>
                );
              })}
            </div>

            {status && (
              <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-emerald-trust/40 bg-accent-soft/50 px-3 py-2 text-[0.68rem] text-ink">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-trust" />
                <div className="min-w-0">
                  <p className="font-semibold">{status.message}</p>
                  {status.href && (
                    <Link
                      href={status.href}
                      onClick={() => setOpen(false)}
                      className="mt-0.5 inline-flex items-center gap-1 font-mono text-emerald-trust underline underline-offset-2"
                    >
                      {t("demo4.openDashboard")} →
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-line/80 bg-surface-muted/50 px-3.5 py-3">
            <p className="mb-2 font-mono text-[0.6rem] font-bold uppercase tracking-[0.18em] text-ink-muted">
              {t("demo4.prefs")}
            </p>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[0.68rem] text-ink-muted">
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
                  className="inline-flex items-center gap-1 rounded-md border border-champagne/50 bg-gold-soft/50 px-2 py-1 text-[0.62rem] font-semibold text-ink hover:border-champagne"
                >
                  <RefreshCw className="h-3 w-3 text-champagne" />
                  {t("common.retry")}
                </button>
              ) : (
                <span className="font-mono">{users.length} {t("demo.profiles")}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface/80 px-2 py-1.5 text-[0.66rem] font-medium text-ink hover:border-emerald-trust/50"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface/80 px-2 py-1.5 text-[0.66rem] font-medium text-ink hover:border-emerald-trust/50"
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
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[0.66rem] font-medium ${
                  dataSaver
                    ? "border-emerald-trust bg-emerald-trust text-white"
                    : "border-line bg-surface/80 text-ink hover:border-emerald-trust/50"
                }`}
              >
                <ZapOff className="h-3.5 w-3.5" />
                {t("prefs.dataSaver")}
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <Link
                href={`/invite/${DEMO_INVITE_TOKEN}`}
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-champagne/50 bg-gold-soft/40 px-2 py-1.5 text-[0.66rem] font-semibold text-ink hover:border-champagne"
              >
                <LinkInviteIcon size={14} />
                {t("shell.quickInvite")}
              </Link>
              <Link
                href="/tenant"
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-trust/50 bg-accent-soft/40 px-2 py-1.5 text-[0.66rem] font-semibold text-ink hover:border-emerald-trust"
              >
                <PassportIcon size={14} />
                {t("nav.dashboard")}
              </Link>
            </div>
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={t("demo4.title")}
        className="glass-panel group flex items-center gap-2.5 rounded-full py-1.5 pr-3 pl-1.5 transition-all hover:border-emerald-trust/60"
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
          <span className="block text-[0.62rem] leading-tight text-ink-muted">
            {t(activeUser.labelKey)} · {t("shell.demoAccount")}
          </span>
        </span>
        <span className="font-mono text-[0.62rem] font-bold text-emerald-trust sm:hidden">
          DEMO
        </span>
        <ChevronUp
          className={`h-4 w-4 text-ink-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
    </div>
  );
}
