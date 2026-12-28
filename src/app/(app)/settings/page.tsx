"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Database, LogOut, Send } from "lucide-react";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { fetchRows, insertRow, type SupportTicketRow } from "@/lib/data";
import { LANGUAGES } from "@/lib/i18n";

export default function SettingsPage() {
  const router = useRouter();
  const {
    t, language, setLanguage, theme, setTheme, textSize, setTextSize, dataSaver, setDataSaver,
    activeUser, activeScore, refresh, logout, dataSource, error: contextError,
  } = useAppContext();
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void fetchRows<SupportTicketRow>("support_tickets", { eq: { user_id: activeUser.id }, order: ["created_at", { ascending: false }] }).then((res) => {
      if (!active) return;
      setTickets(res.rows);
      setError(res.error);
    });
    return () => { active = false; };
  }, [activeUser]);

  const submitTicket = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeUser || !subject.trim() || !message.trim()) return;
    setBusy(true);
    const { error: insertError } = await insertRow<SupportTicketRow>("support_tickets", {
      user_id: activeUser.id,
      category: "general",
      subject: subject.trim(),
      status: "open",
      description: message.trim(),
    });
    setBusy(false);
    if (insertError) { setError(insertError); return; }
    setSubject("");
    setMessage("");
    setNotice(t("settings.ticketSent"));
    const res = await fetchRows<SupportTicketRow>("support_tickets", { eq: { user_id: activeUser.id }, order: ["created_at", { ascending: false }] });
    setTickets(res.rows);
  };

  const bannerError = contextError ?? error;
  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("settings.eyebrow")} title={t("settings.title")} subtitle={t("settings.subtitle")} />
      {bannerError && <ErrorBanner message={bannerError} onRetry={refresh} />}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("auth.signedInAs")} value={activeUser?.full_name ?? "-"} hint={activeUser?.phone ?? ""} />
        <StatCard label={`${t("share.pinLabel")} / ${t("score.currentScore")}`} value={activeScore ? `${activeScore.total_score}/1000` : "-"} hint={activeScore?.tier ?? ""} accent="gold" />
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

      <section className="executive-card mt-5 p-5">
        <h2 className="font-display text-base font-bold text-ink">{t("settings.helpDesk")}</h2>
        <p className="mt-1 text-xs text-ink-muted">{t("settings.helpDesc")}</p>
        <form onSubmit={(e) => void submitTicket(e)} className="mt-4 space-y-3">
          <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t("settings.subject")}
            className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
          <textarea required rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t("settings.message")}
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
                    <p className="mt-0.5 text-ink-muted">{tk.category} · {tk.created_at.slice(0, 10)}</p>
                  </div>
                  <span className="font-semibold uppercase text-emerald-trust">{tk.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
