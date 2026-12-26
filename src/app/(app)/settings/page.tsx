"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  HelpCircle,
  MessageSquarePlus,
  Monitor,
  Moon,
  Search,
  Sun,
  Type,
  Users,
  ZapOff,
} from "lucide-react";
import { SettingsIcon, VerifiedSealIcon } from "@/components/Icons";
import { Badge, EmptyState, Field, PageHeader, S3 } from "@/components/Sprint3UI";
import { useAppContext } from "@/context/AppContext";
import type { Role } from "@/lib/demo-data";
import { SPRINT3_FAQS } from "@/lib/sprint3-faq";
import {
  getSupportTickets,
  saveSupportTicket,
  syncSupportTickets,
  type SupportTicketRecord,
} from "@/lib/sprint3-store";

const LANG_TAGS = [
  { code: "kiny", label: "KINY" },
  { code: "eng", label: "ENG" },
  { code: "fre", label: "FRE" },
  { code: "kisw", label: "KISW" },
] as const;

export default function SettingsPage() {
  const {
    t,
    language,
    theme,
    setTheme,
    textSize,
    setTextSize,
    dataSaver,
    setDataSaver,
    users,
    activeUser,
    role,
    setActiveUserId,
    retrySupabase,
    supabaseDegraded,
  } = useAppContext();
  const [query, setQuery] = useState("");
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [category, setCategory] = useState<"helpdesk" | "suggestion" | "general">("helpdesk");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState<SupportTicketRecord | null>(null);

  const refresh = useCallback(() => setTickets(getSupportTickets()), []);

  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(async () => {
      if (mounted) refresh();
      await syncSupportTickets();
      if (mounted) refresh();
    });
    return () => {
      mounted = false;
    };
  }, [refresh]);

  const filteredFaqs = SPRINT3_FAQS.filter((faq) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return LANG_TAGS.some(({ code }) =>
      `${faq.q[code]} ${faq.a[code]}`.toLowerCase().includes(q),
    );
  });

  const submitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      setError(t("settings.formRequired"));
      setSubmitted(null);
      return;
    }
    setError("");
    const record = saveSupportTicket({
      category,
      subject: subject.trim(),
      message: message.trim(),
      language,
      user_name: activeUser.full_name,
    });
    setSubmitted(record);
    setSubject("");
    setMessage("");
    refresh();
  };

  const switchRole = (next: Role) => {
    const user = users.find((u) => u.role === next);
    if (user) setActiveUserId(user.id);
  };

  return (
    <div>
      <PageHeader
        eyebrow={t("settings.eyebrow")}
        title={t("settings.title")}
        subtitle={t("settings.subtitle")}
      />

      {/* Instant role switcher */}
      <section className="executive-card mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-ink">{t("settings.roleSwitcher")}</h2>
              <p className="text-xs text-ink-muted">{t("settings.roleSwitcherDesc")}</p>
            </div>
          </div>
          <Badge tone="gold">{activeUser.full_name}</Badge>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(
            [
              { target: "tenant" as Role, label: "settings.switchToTenant" as const, href: "/tenant" },
              { target: "owner" as Role, label: "settings.switchToOwner" as const, href: "/owner" },
              { target: "bank" as Role, label: "settings.switchToBank" as const, href: "/bank" },
            ]
          ).map((item) => (
            <button
              key={item.target}
              type="button"
              onClick={() => switchRole(item.target)}
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-xs font-bold transition-colors ${
                role === item.target
                  ? "border-emerald-trust bg-emerald-trust text-white"
                  : "border-line bg-surface text-ink hover:border-emerald-trust/60"
              }`}
            >
              <span>{t(item.label)}</span>
              <span className="font-mono text-[0.62rem] opacity-80">
                {role === item.target ? "ACTIVE" : item.href}
              </span>
              {role === item.target && <Check className="h-4 w-4" />}
            </button>
          ))}
        </div>
      </section>

      {/* Display preferences */}
      <section className="executive-card mb-6 p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-soft text-champagne">
            <SettingsIcon size={21} />
          </span>
          <h2 className="font-display text-base font-bold text-ink">{t("settings.preferences")}</h2>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <p className={S3.label}>{t("prefs.theme")}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  theme === "light" ? "border-emerald-trust bg-accent-soft/60 text-emerald-trust" : "border-line bg-surface text-ink-muted"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />{t("prefs.light")}
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  theme === "dark" ? "border-emerald-trust bg-accent-soft/60 text-emerald-trust" : "border-line bg-surface text-ink-muted"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />{t("prefs.dark")}
              </button>
            </div>
          </div>
          <div>
            <p className={S3.label}>{t("prefs.textSize")}</p>
            <div className="flex gap-2">
              {(
                [
                  { value: "normal" as const, label: "prefs.normal" as const },
                  { value: "large" as const, label: "prefs.large" as const },
                  { value: "extraLarge" as const, label: "settings.textXlarge" as const },
                ]
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTextSize(option.value)}
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl border px-2 py-2 text-[0.68rem] font-semibold ${
                    textSize === option.value
                      ? "border-emerald-trust bg-accent-soft/60 text-emerald-trust"
                      : "border-line bg-surface text-ink-muted"
                  }`}
                >
                  <Type className="h-3 w-3" />
                  {t(option.label)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className={S3.label}>{t("prefs.dataSaver")}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDataSaver(!dataSaver)}
                aria-pressed={dataSaver}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  dataSaver
                    ? "border-emerald-trust bg-emerald-trust text-white"
                    : "border-line bg-surface text-ink-muted"
                }`}
              >
                <ZapOff className="h-3.5 w-3.5" />
                {dataSaver ? t("common.done") : t("prefs.dataSaver")}
              </button>
              {supabaseDegraded && (
                <button type="button" onClick={retrySupabase} className={S3.btnSecondary}>
                  <Monitor className="h-3.5 w-3.5" />
                  {t("common.retry")}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Searchable 4-language FAQs */}
        <section className="executive-card p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <HelpCircle className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-ink">{t("settings.faqTitle")}</h2>
              <p className="text-xs text-ink-muted">{t("settings.faqDesc")}</p>
            </div>
          </div>
          <label className="relative mt-4 block">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-ink-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("settings.searchFaq")}
              className={`${S3.input} !pl-10`}
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {LANG_TAGS.map((tag) => (
              <Badge key={tag.code} tone={language === tag.code ? "emerald" : "neutral"}>
                {tag.label}
              </Badge>
            ))}
          </div>
          <div className="mt-4 space-y-3">
            {filteredFaqs.length === 0 ? (
              <EmptyState>{t("settings.noFaq")}</EmptyState>
            ) : (
              filteredFaqs.map((faq) => (
                <details
                  key={faq.id}
                  className="group rounded-xl border border-line bg-surface-muted/40 p-3.5"
                >
                  <summary className="cursor-pointer text-xs font-bold text-ink">
                    {faq.q[language]}
                  </summary>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted">{faq.a[language]}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {LANG_TAGS.map((tag) => (
                      <span key={tag.code} className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[0.55rem] text-ink-muted">
                        {tag.label}
                      </span>
                    ))}
                  </div>
                </details>
              ))
            )}
          </div>
        </section>

        {/* Help desk & suggestion box */}
        <section className="executive-card p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-soft text-champagne">
              <MessageSquarePlus className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-ink">{t("settings.helpTitle")}</h2>
              <p className="text-xs text-ink-muted">{t("settings.helpDesc")}</p>
            </div>
          </div>

          <form onSubmit={submitTicket} className="mt-4 space-y-3">
            <Field label={t("settings.category")}>
              <select
                className={S3.input}
                value={category}
                onChange={(e) => setCategory(e.target.value as "helpdesk" | "suggestion" | "general")}
              >
                <option value="helpdesk">{t("settings.helpDesk")}</option>
                <option value="suggestion">{t("settings.suggestion")}</option>
                <option value="general">{t("settings.general")}</option>
              </select>
            </Field>
            <Field label={t("settings.subject")}>
              <input
                className={S3.input}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Rent receipt verification question"
              />
            </Field>
            <Field label={t("settings.message")}>
              <textarea
                rows={4}
                className={S3.input}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your request or suggestion…"
              />
            </Field>
            {error && <p className="text-xs font-semibold text-red-600 dark:text-red-400">{error}</p>}
            {submitted && (
              <p className="flex items-center gap-2 rounded-xl border border-emerald-trust/40 bg-accent-soft/40 px-3 py-2 text-xs font-semibold text-emerald-trust">
                <VerifiedSealIcon size={15} />
                {t("settings.ticketSent")} · {t("settings.ticketRef")}: {submitted.id}
              </p>
            )}
            <button type="submit" className={`${S3.btnPrimary} w-full`}>
              <MessageSquarePlus className="h-4 w-4" />
              {t("settings.sendTicket")}
            </button>
          </form>

          <h3 className="mt-6 text-xs font-bold text-ink">{t("settings.tickets")}</h3>
          {tickets.length === 0 ? (
            <div className="mt-2"><EmptyState>{t("settings.noTickets")}</EmptyState></div>
          ) : (
            <div className="mt-2 space-y-2">
              {tickets.map((ticket) => (
                <div key={ticket.id} className="rounded-xl border border-line bg-surface-muted/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-ink">{ticket.subject}</p>
                    <Badge tone="gold">{ticket.status}</Badge>
                  </div>
                  <p className="mt-1 text-[0.7rem] text-ink-muted">{ticket.message}</p>
                  <p className="mt-1 font-mono text-[0.62rem] text-ink-muted">
                    {ticket.id} · {ticket.language.toUpperCase()} · {new Date(ticket.created_at).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
