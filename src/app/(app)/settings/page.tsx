"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Database, LogOut, Send, ShieldCheck, Sparkles } from "lucide-react";
import { FeeLedgerPanel } from "@/components/FeeLedgerPanel";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { statusTranslationKey, ticketCategoryTranslationKey } from "@/lib/ui-labels";
import { fetchRows, insertRow, makeCode, randomDigits, type SupportTicketRow } from "@/lib/data";
import { LANGUAGES, tierTranslationKey, type TranslationKey } from "@/lib/i18n";
import { apiFetch, writeSession, type Session } from "@/lib/auth";
import { getDefaultHref, type Role } from "@/lib/navigation";

type SwitchTarget = "super_admin" | "developer" | "demo_owner" | "tenant";
type DevCategory = "suggestion" | "product_question";
type DisputeCategory = "payment_issue" | "score_dispute";

const ROLE_LABEL_KEY: Record<SwitchTarget, TranslationKey> = {
  super_admin: "ui.settings.roleBoss",
  developer: "ui.settings.roleDev",
  demo_owner: "ui.settings.roleDemoOwner",
  tenant: "ui.settings.roleTenantView",
};

const STAGE_KEY: Record<string, TranslationKey> = {
  new_idea: "ui.settings.stage.new_idea",
  under_review: "ui.settings.stage.under_review",
  building_next: "ui.settings.stage.building_next",
  shipped: "ui.settings.stage.shipped",
};

export default function SettingsPage() {
  const router = useRouter();
  const {
    t, language, setLanguage, theme, setTheme, textSize, setTextSize, dataSaver, setDataSaver,
    activeUser, activeScore, role, refresh, logout, dataSource, error: contextError,
  } = useAppContext();
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Quick role switching (OTP-gated, with sandbox convenience code).
  const [switchTarget, setSwitchTarget] = useState<SwitchTarget | null>(null);
  const [switchPhone, setSwitchPhone] = useState<string | null>(null);
  const [switchSandboxCode, setSwitchSandboxCode] = useState<string | null>(null);
  const [switchCode, setSwitchCode] = useState("");
  const [switching, setSwitching] = useState(false);

  // Split feedback forms: developer roadmap vs Help Desk disputes.
  const [devCategory, setDevCategory] = useState<DevCategory>("suggestion");
  const [devSubject, setDevSubject] = useState("");
  const [devMessage, setDevMessage] = useState("");
  const [disputeCategory, setDisputeCategory] = useState<DisputeCategory>("payment_issue");
  const [disputeSubject, setDisputeSubject] = useState("");
  const [disputeMessage, setDisputeMessage] = useState("");

  const loadTickets = useCallback(async (userId: string) => {
    const res = await fetchRows<SupportTicketRow>("support_tickets", {
      eq: { user_id: userId },
      order: ["created_at", { ascending: false }],
      limit: 50,
    });
    // Only real user tickets belonging to this user — never system/escrow/fee/store envelopes.
    setTickets(res.rows.filter((tk) => !tk.subject?.startsWith("SYS:") && tk.user_id === userId));
    setError(res.error);
  }, []);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void fetchRows<SupportTicketRow>("support_tickets", {
      eq: { user_id: activeUser.id },
      order: ["created_at", { ascending: false }],
      limit: 50,
    }).then((res) => {
      if (!active) return;
      setTickets(res.rows.filter((tk) => !tk.subject?.startsWith("SYS:") && tk.user_id === activeUser.id));
      setError(res.error);
    });
    return () => { active = false; };
  }, [activeUser]);

  const submitFeedback = async (
    event: FormEvent,
    kind: "dev" | "dispute",
  ) => {
    event.preventDefault();
    if (!activeUser) return;
    const subject = kind === "dev" ? devSubject : disputeSubject;
    const message = kind === "dev" ? devMessage : disputeMessage;
    const category: DevCategory | DisputeCategory = kind === "dev" ? devCategory : disputeCategory;
    if (!subject.trim() || !message.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const { error: insertError } = await insertRow<SupportTicketRow>("support_tickets", {
      user_id: activeUser.id,
      ticket_code: `${makeCode("TKT", 5)}${randomDigits(3)}`,
      category,
      subject: subject.trim().slice(0, 180),
      status: "open",
      description: message.trim(),
    });
    setBusy(false);
    if (insertError) { setError(insertError); return; }
    if (kind === "dev") {
      setDevSubject("");
      setDevMessage("");
      setNotice(t("ui.settings.sentToDev"));
    } else {
      setDisputeSubject("");
      setDisputeMessage("");
      setNotice(t("ui.settings.sentToHelpDesk"));
    }
    await loadTickets(activeUser.id);
  };

  const beginRoleSwitch = async (target: SwitchTarget) => {
    setSwitching(true);
    setError(null);
    setNotice(null);
    setSwitchTarget(target);
    setSwitchPhone(null);
    setSwitchSandboxCode(null);
    setSwitchCode("");
    try {
      const res = await apiFetch<{
        phone: string;
        sandbox?: boolean;
        devCode?: string;
        message: string;
      }>("/api/auth/switch-role", {
        method: "POST",
        body: JSON.stringify({ action: "request", target }),
      });
      setSwitchPhone(res.phone);
      setSwitchSandboxCode(res.sandbox ? (res.devCode ?? null) : null);
      if (res.sandbox && res.devCode) setSwitchCode(res.devCode);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.settings.switchRequestFailed"));
      setSwitchTarget(null);
    } finally {
      setSwitching(false);
    }
  };

  const confirmRoleSwitch = async () => {
    if (!switchTarget) return;
    setSwitching(true);
    setError(null);
    try {
      const res = await apiFetch<{
        session: Session;
        role: Role;
      }>("/api/auth/switch-role", {
        method: "POST",
        body: JSON.stringify({ action: "confirm", target: switchTarget, code: switchCode }),
      });
      writeSession(res.session);
      setSwitchTarget(null);
      setSwitchSandboxCode(null);
      setSwitchCode("");
      setNotice(t("ui.settings.switchDone", { role: t(ROLE_LABEL_KEY[switchTarget]) }));
      await refresh();
      router.push(getDefaultHref(res.role));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.settings.switchVerifyFailed"));
    } finally {
      setSwitching(false);
    }
  };

  const bannerError = contextError ?? error;
  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("settings.eyebrow")} title={t("settings.title")} subtitle={t("settings.subtitle")} />
      {bannerError && <ErrorBanner message={bannerError} title={t("ui.common.notice")} onRetry={refresh} />}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("auth.signedInAs")} value={activeUser?.full_name ?? "-"} hint={`${activeUser?.phone ?? ""} · ${role === "owner" || role === "super_admin" || role === "developer" ? t("ui.settings.landlord") : t("ui.settings.tenant")}`} />
        <StatCard
          label={t("score.currentScore")}
          value={activeScore ? `${activeScore.total_score}/100` : "-"}
          hint={activeScore ? t(tierTranslationKey(activeScore.tier, role !== "tenant")) : ""}
          accent="gold"
        />
        <StatCard label={t("common.online")} value={dataSource === "supabase" ? t("common.online") : t("common.offline")} hint={t("live.hint")} accent="neutral" />
      </div>

      <section className="executive-card mt-5 p-5">
        <h2 className="font-display text-base font-bold text-ink">{t("settings.general")}</h2>
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("lang.label")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                    language === lang.code ? "border-emerald-trust bg-accent-soft/60 text-emerald-trust" : "border-line bg-surface text-ink-muted"
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("prefs.theme")}</p>
            <div className="mt-2 flex gap-2">
              {(["light", "dark"] as const).map((mode) => (
                <button key={mode} type="button" onClick={() => setTheme(mode)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                    theme === mode ? "border-emerald-trust bg-accent-soft/60 text-emerald-trust" : "border-line bg-surface text-ink-muted"
                  }`}>
                  {mode === "light" ? t("prefs.light") : t("prefs.dark")}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("prefs.textSize")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["normal", "large", "extraLarge"] as const).map((size) => (
                <button key={size} type="button" onClick={() => setTextSize(size)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                    textSize === size ? "border-emerald-trust bg-accent-soft/60 text-emerald-trust" : "border-line bg-surface text-ink-muted"
                  }`}>
                  {size === "normal" ? t("prefs.normal") : size === "large" ? t("prefs.large") : t("settings.textXlarge")}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("prefs.dataSaver")}</p>
            <label className="mt-2 inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink">
              <input type="checkbox" checked={dataSaver} onChange={(e) => setDataSaver(e.target.checked)} className="h-4 w-4 accent-[#0D9488]" />
              {t("prefs.dataSaver")}
            </label>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
          <button type="button" onClick={refresh} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink">
            <Database className="h-3.5 w-3.5 text-emerald-trust" />
            {t("common.retry")}
          </button>
          <button
            type="button"
            onClick={() => { logout(); router.push("/"); }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-champagne/40 bg-gold-soft/50 px-3.5 py-2 text-xs font-semibold text-champagne"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t("auth.signOut")}
          </button>
        </div>
      </section>

      {/* OTP-gated quick role switch for executive / developer / demo views */}
      <section className="executive-card mt-5 p-5">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
          <div>
            <h2 className="font-display text-base font-bold text-ink">{t("ui.settings.quickSwitchTitle")}</h2>
            <p className="mt-1 text-xs text-ink-muted">{t("ui.settings.quickSwitchHint")}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(["super_admin", "developer", "demo_owner", "tenant"] as const).map((target) => (
            <button
              key={target}
              type="button"
              disabled={switching}
              onClick={() => void beginRoleSwitch(target)}
              className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors disabled:opacity-50 ${
                role === target || (target === "demo_owner" && role === "owner")
                  ? "border-[#0D9488] bg-accent-soft/60 text-[#0F766E]"
                  : "border-line bg-surface text-ink hover:border-[#0D9488]/50"
              }`}
            >
              {t(ROLE_LABEL_KEY[target])}
              <span className="mt-1 block text-[0.65rem] font-normal text-ink-muted">
                {switching && switchTarget === target ? t("ui.settings.switching") : t("ui.settings.switchNow")}
              </span>
            </button>
          ))}
        </div>
        {switchTarget && (
          <div className="mt-4 rounded-xl border border-[#D97706]/40 bg-gold-soft/30 p-4">
            <p className="text-xs font-bold text-ink">{t(ROLE_LABEL_KEY[switchTarget])}</p>
            {switchPhone && (
              <p className="mt-1 text-xs text-ink-muted">
                {t("ui.settings.switchHintFor", { phone: switchPhone, role: t(ROLE_LABEL_KEY[switchTarget]) })}
              </p>
            )}
            {switchSandboxCode && (
              <p className="mt-2 rounded-lg bg-surface px-3 py-2 font-mono text-xs font-bold text-[#0F766E]">
                {t("ui.settings.switchSandbox", { code: switchSandboxCode })}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                value={switchCode}
                onChange={(e) => setSwitchCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                maxLength={6}
                placeholder={t("ui.settings.switchCodeLabel")}
                className="w-48 rounded-xl border border-line bg-surface px-3 py-2 font-mono text-sm tracking-widest text-ink"
              />
              <button
                type="button"
                disabled={switching || switchCode.length !== 6}
                onClick={() => void confirmRoleSwitch()}
                className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {t("ui.settings.switchConfirm")}
              </button>
              <button
                type="button"
                onClick={() => { setSwitchTarget(null); setSwitchSandboxCode(null); setSwitchCode(""); }}
                className="rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-muted"
              >
                {t("ui.settings.switchCancel")}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Escrow & platform fee records live in their own section — never mixed into Help Desk. */}
      <FeeLedgerPanel scopeLabel={t("ui.settings.feeRecordsLabel", { name: activeUser?.full_name ?? "" })} />

      {/* Split 1: product ideas & questions -> Developer Insights roadmap */}
      <section className="executive-card mt-5 p-5">
        <div className="flex items-start gap-2">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
          <div>
            <h2 className="font-display text-base font-bold text-ink">{t("ui.settings.suggestionTitle")}</h2>
            <p className="mt-1 text-xs text-ink-muted">{t("ui.settings.suggestionHint")}</p>
          </div>
        </div>
        <form onSubmit={(e) => void submitFeedback(e, "dev")} className="mt-4 space-y-3">
          <div>
            <label htmlFor="dev-category" className="mb-1 block text-xs font-semibold text-ink-muted">{t("ui.settings.suggestionType")}</label>
            <select
              id="dev-category"
              value={devCategory}
              onChange={(e) => setDevCategory(e.target.value as DevCategory)}
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink"
            >
              <option value="suggestion">{t("ui.settings.typeSuggestion")}</option>
              <option value="product_question">{t("ui.settings.typeQuestion")}</option>
            </select>
          </div>
          <input required value={devSubject} onChange={(e) => setDevSubject(e.target.value)} placeholder={t("settings.subject")}
            className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
          <textarea required rows={3} value={devMessage} onChange={(e) => setDevMessage(e.target.value)} placeholder={t("settings.message")}
            className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
          <button type="submit" disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">
            <Send className="h-3.5 w-3.5" />
            {t("ui.settings.sendToDev")}
          </button>
        </form>
      </section>

      {/* Split 2: payment & lease disputes -> Help Desk only */}
      <section className="executive-card mt-5 p-5">
        <h2 className="font-display text-base font-bold text-ink">{t("ui.settings.disputeTitle")}</h2>
        <p className="mt-1 text-xs text-ink-muted">{t("ui.settings.disputeHint")}</p>
        <p className="mt-2 text-[0.7rem] text-ink-muted">{t("ui.settings.helpDeskOnly")}</p>
        <form onSubmit={(e) => void submitFeedback(e, "dispute")} className="mt-4 space-y-3">
          <div>
            <label htmlFor="dispute-category" className="mb-1 block text-xs font-semibold text-ink-muted">{t("ui.settings.disputeCategory")}</label>
            <select
              id="dispute-category"
              value={disputeCategory}
              onChange={(e) => setDisputeCategory(e.target.value as DisputeCategory)}
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink"
            >
              <option value="payment_issue">{t("ui.settings.categoryPayment")}</option>
              <option value="score_dispute">{t("ui.settings.categoryScore")}</option>
            </select>
          </div>
          <input required value={disputeSubject} onChange={(e) => setDisputeSubject(e.target.value)} placeholder={t("settings.subject")}
            className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
          <textarea required rows={3} value={disputeMessage} onChange={(e) => setDisputeMessage(e.target.value)} placeholder={t("settings.message")}
            className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
          {notice && <p className="text-xs font-semibold text-emerald-trust">{notice}</p>}
          <button type="submit" disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
            <Send className="h-3.5 w-3.5" />
            {t("settings.sendTicket")}
          </button>
        </form>
        <div className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("settings.tickets")}</h3>
          {!tickets.length ? (
            <div className="mt-3"><EmptyState title={t("settings.noTickets")} /></div>
          ) : (
            <ul className="mt-3 space-y-2">
              {tickets.map((tk) => (
                <li key={tk.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/50 px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-ink">{tk.subject}</p>
                    <p className="mt-0.5 text-ink-muted">{tk.ticket_code} · {t(ticketCategoryTranslationKey(tk.category))} · {tk.created_at.slice(0, 10)}</p>
                    {tk.description && <p className="mt-1 text-ink-muted">{tk.description}</p>}
                    {tk.admin_reply && <p className="mt-1 font-semibold text-[#0F766E]">{t("ui.settings.devResponse")}: {tk.admin_reply}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-semibold uppercase text-emerald-trust">{t(statusTranslationKey(tk.status))}</span>
                    {tk.roadmap_stage && STAGE_KEY[tk.roadmap_stage] && (
                      <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[0.65rem] font-bold text-champagne">
                        {t("ui.settings.roadmapStage")}: {t(STAGE_KEY[tk.roadmap_stage])}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
