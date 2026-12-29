"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Cpu, Globe2, MessageSquareText, RefreshCw, Send, ShieldCheck, Smartphone, Zap } from "lucide-react";
import { apiFetch } from "@/lib/auth";
import type { DevInsights, RoadmapStage } from "@/lib/server/dev-data";
import { ErrorBanner, LoadingState, PageHeader, StatCard } from "@/components/ProductionUI";

const STAGES: { key: RoadmapStage; label: string; color: string }[] = [
  { key: "new_idea", label: "New Idea", color: "bg-slate-100 text-slate-700" },
  { key: "under_review", label: "Under Review", color: "bg-amber-100 text-amber-800" },
  { key: "building_next", label: "Building Next", color: "bg-sky-100 text-sky-800" },
  { key: "shipped", label: "Shipped", color: "bg-emerald-100 text-emerald-800" },
];

const FLAG_TITLES: Record<string, { title: string; hint: string }> = {
  phone_only_signup: {
    title: "Phone-only signup",
    hint: "Allow new tenants to start with phone OTP before full NIDA onboarding.",
  },
  ussd_gatouche_menu: {
    title: "USSD *801*909# Gatouche menu",
    hint: "Serve the live USSD trust-check menu on the Africa's Talking webhook.",
  },
  bank_integrity_portal: {
    title: "Bank Integrity Portal",
    hint: "Show the bank verification and integrity certificate portal in navigation.",
  },
  require_strict_nida: {
    title: "Require strict NIDA verification",
    hint: "Block registration until live NIDA eKYC confirms the national ID.",
  },
};

export default function DevInsightsPage() {
  const [insights, setInsights] = useState<DevInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyTicket, setBusyTicket] = useState<string | null>(null);
  const [busyFlag, setBusyFlag] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DevInsights>("/api/dev/insights");
      setInsights(res);
      setReplyDraft(Object.fromEntries(res.tickets.map((tk) => [tk.id, tk.admin_reply ?? ""])));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load developer insights.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => (active ? load() : undefined));
    return () => { active = false; };
  }, [load]);

  const patchTicket = async (id: string, patch: { roadmap_stage?: RoadmapStage; admin_reply?: string }) => {
    setBusyTicket(id);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/dev/tickets/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await load();
      setNotice(patch.admin_reply !== undefined ? "Developer response saved to Supabase." : "Roadmap stage updated live.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update feedback item.");
    } finally {
      setBusyTicket(null);
    }
  };

  const toggleFlag = async (key: string, is_enabled: boolean) => {
    setBusyFlag(key);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/dev/flags", {
        method: "PATCH",
        body: JSON.stringify({ flag_key: key, is_enabled }),
      });
      await load();
      setNotice(`${FLAG_TITLES[key]?.title ?? key} is now ${is_enabled ? "ON" : "OFF"} live — no redeploy required.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not toggle feature flag.");
    } finally {
      setBusyFlag(null);
    }
  };

  const telemetry = insights?.telemetry;

  return (
    <div className="flex flex-1 flex-col gap-5">
      <PageHeader
        eyebrow="DEVELOPER INSIGHTS · VOICE OF THE USER · LIVE TELEMETRY"
        title="Lead Developer Portal"
        subtitle="Real user ideas and product questions from Supabase, live system health, and production feature flags that switch without a redeploy."
      />
      {error && <ErrorBanner message={error} onRetry={() => void load()} />}
      {notice && <p className="rounded-xl border border-emerald-trust/40 bg-accent-soft/60 px-4 py-2 text-xs font-semibold text-[#0F766E]">{notice}</p>}

      {loading && !insights ? <LoadingState label="Loading developer telemetry…" /> : insights && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Voice of the User" value={String(insights.tickets.length)} hint="Suggestions & product questions only" />
            <StatCard label="In Build / Shipped" value={String(insights.tickets.filter((t) => t.roadmap_stage === "building_next" || t.roadmap_stage === "shipped").length)} hint="Active roadmap items" accent="gold" />
            <StatCard label="Supabase Ping" value={telemetry ? `${telemetry.supabase.latency_ms} ms` : "-"} hint={telemetry?.supabase.status ?? "-"} />
            <StatCard label="Active Flags" value={String(insights.flags.filter((f) => f.is_enabled).length)} hint={`${insights.flags.length} managed flags`} accent="neutral" />
          </div>

          {/* Voice of the User */}
          <section className="executive-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  <MessageSquareText className="h-4 w-4 text-[#0D9488]" />
                  Voice of the User
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Strictly <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[0.7rem]">suggestion</code> and{" "}
                  <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[0.7rem]">product_question</code> from{" "}
                  <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[0.7rem]">support_tickets</code>. Payment issues and Trust Score disputes remain with Help Desk.
                </p>
              </div>
              <button type="button" onClick={() => void load()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink">
                <RefreshCw className="h-3.5 w-3.5 text-[#0D9488]" />
                Refresh
              </button>
            </div>

            {!insights.tickets.length ? (
              <p className="mt-4 rounded-xl border border-dashed border-line bg-surface-muted/50 p-4 text-xs text-ink-muted">
                No user suggestions or product questions yet. When users submit one in Settings, it appears here immediately.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {insights.tickets.map((tk) => (
                  <article key={tk.id} className="rounded-xl border border-line bg-surface-muted/40 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide ${tk.category === "suggestion" ? "bg-[#CCFBF1] text-[#0F766E]" : "bg-gold-soft text-champagne"}`}>
                            {tk.category === "suggestion" ? "Suggestion" : "Product Question"}
                          </span>
                          <span className="font-mono text-[0.68rem] text-ink-muted">{tk.ticket_code} · {tk.created_at.slice(0, 10)}</span>
                        </div>
                        <h3 className="mt-2 font-display text-sm font-bold text-ink">{tk.subject}</h3>
                        {tk.description && <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-ink-muted">{tk.description}</p>}
                      </div>
                      <label className="w-full sm:w-44">
                        <span className="mb-1 block text-[0.65rem] font-semibold uppercase tracking-wider text-ink-muted">Roadmap Stage</span>
                        <select
                          value={tk.roadmap_stage}
                          disabled={busyTicket === tk.id}
                          onChange={(e) => void patchTicket(tk.id, { roadmap_stage: e.target.value as RoadmapStage })}
                          className={`w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold ${STAGES.find((s) => s.key === tk.roadmap_stage)?.color ?? ""}`}
                        >
                          {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                        </select>
                      </label>
                    </div>
                    <div className="mt-3 border-t border-line pt-3">
                      <label htmlFor={`reply-${tk.id}`} className="mb-1 block text-[0.65rem] font-semibold uppercase tracking-wider text-ink-muted">
                        Developer Response
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id={`reply-${tk.id}`}
                          value={replyDraft[tk.id] ?? ""}
                          onChange={(e) => setReplyDraft((d) => ({ ...d, [tk.id]: e.target.value }))}
                          placeholder="Write a public response for this user…"
                          className="flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
                        />
                        <button
                          type="button"
                          disabled={busyTicket === tk.id || (replyDraft[tk.id] ?? "").trim() === (tk.admin_reply ?? "").trim()}
                          onClick={() => void patchTicket(tk.id, { admin_reply: replyDraft[tk.id] ?? "" })}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0D9488] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" />
                          Save Response
                        </button>
                      </div>
                      {tk.admin_reply && (
                        <p className="mt-2 text-[0.7rem] text-[#0F766E]">Saved response: {tk.admin_reply}</p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* System Health & Telemetry */}
          <section className="executive-card p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
              <Activity className="h-4 w-4 text-[#D97706]" />
              System Health &amp; Telemetry
            </h2>
            {telemetry && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <TelemetryCard
                  icon={<DatabaseDot />}
                  title="Supabase"
                  status={telemetry.supabase.status === "live" ? "LIVE" : "ERROR"}
                  ok={telemetry.supabase.status === "live"}
                  detail={`${telemetry.supabase.latency_ms} ms ping · Live anon REST`}
                />
                <TelemetryCard
                  icon={<Smartphone className="h-4 w-4" />}
                  title="SMS / OTP Gateway"
                  status={telemetry.smsGateway.status === "configured" ? "CONFIGURED" : "SANDBOX"}
                  ok
                  detail={`${telemetry.smsGateway.provider} · ${telemetry.smsGateway.otp_mode}`}
                />
                <TelemetryCard
                  icon={<ShieldCheck className="h-4 w-4" />}
                  title="Payment Split Rails"
                  status={telemetry.paymentSplitRails.status === "live" ? "LIVE" : "ERROR"}
                  ok={telemetry.paymentSplitRails.status === "live"}
                  detail={`${telemetry.paymentSplitRails.verified_payments} verified · ${telemetry.paymentSplitRails.fee_volume_rwf.toLocaleString()} RWF fees`}
                />
                <TelemetryCard
                  icon={<Zap className="h-4 w-4" />}
                  title="USSD *801*909# Handler"
                  status={telemetry.ussdHandler.status.toUpperCase()}
                  ok={telemetry.ussdHandler.status !== "disabled"}
                  detail={`Africa's Talking service code ${telemetry.ussdHandler.service_code_configured ? "set" : "unset"} · Menu ${telemetry.ussdHandler.menu_enabled ? "on" : "off"}`}
                />
              </div>
            )}
            {telemetry && (
              <div className="mt-5 rounded-xl border border-line bg-surface-muted/40 p-4">
                <p className="flex items-center gap-2 text-xs font-bold text-ink">
                  <Globe2 className="h-4 w-4 text-[#0D9488]" />
                  Language Distribution (users.preferred_lang)
                </p>
                <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-surface">
                  {telemetry.languages.map((l, i) => (
                    <span
                      key={l.key}
                      style={{ width: `${l.percent}%`, background: ["#0D9488", "#0F172A", "#D97706", "#94A3B8"][i] }}
                      title={`${l.key}: ${l.count}`}
                    />
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {telemetry.languages.map((l, i) => (
                    <div key={l.key} className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 text-ink-muted">
                        <span className="h-2 w-2 rounded-full" style={{ background: ["#0D9488", "#0F172A", "#D97706", "#94A3B8"][i] }} />
                        {l.key}
                      </span>
                      <span className="font-bold text-ink">{l.percent}% <span className="font-normal text-ink-muted">({l.count})</span></span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Live Feature Flags */}
          <section className="executive-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  <Cpu className="h-4 w-4 text-[#0D9488]" />
                  Live Feature Flags
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Toggle live behaviour with no redeploy. Source: <code className="font-mono">{insights.flagSource}</code>.
                  Flags are enforced by registration, navigation and the USSD webhook.
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {insights.flags.map((flag) => (
                <div key={flag.key} className="rounded-xl border border-line bg-surface-muted/40 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-[0.68rem] text-ink-muted">{flag.key}</p>
                      <p className="mt-0.5 text-sm font-bold text-ink">{FLAG_TITLES[flag.key]?.title ?? flag.label}</p>
                      <p className="mt-1 text-xs text-ink-muted">{FLAG_TITLES[flag.key]?.hint ?? flag.description}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={flag.is_enabled}
                      aria-label={`Toggle ${flag.key}`}
                      disabled={busyFlag === flag.key}
                      onClick={() => void toggleFlag(flag.key, !flag.is_enabled)}
                      className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${flag.is_enabled ? "bg-[#0D9488]" : "bg-slate-300"}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${flag.is_enabled ? "translate-x-6" : "translate-x-1"}`} />
                    </button>
                  </div>
                  <p className="mt-3 border-t border-line pt-2 font-mono text-[0.65rem] text-ink-muted">
                    {flag.is_enabled ? "ON" : "OFF"} · {flag.source}
                    {flag.updated_at ? ` · ${flag.updated_at.slice(0, 16).replace("T", " ")} UTC` : ""}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function TelemetryCard({ icon, title, status, ok, detail }: {
  icon: React.ReactNode;
  title: string;
  status: string;
  ok: boolean;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface-muted/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-bold text-ink">{icon}{title}</span>
        <span className={`rounded-full px-2 py-0.5 font-mono text-[0.65rem] font-bold ${ok ? "bg-[#CCFBF1] text-[#0F766E]" : "bg-red-100 text-red-700"}`}>
          {status}
        </span>
      </div>
      <p className="mt-2 text-[0.7rem] leading-relaxed text-ink-muted">{detail}</p>
    </div>
  );
}

function DatabaseDot() {
  return <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#0D9488]" />;
}
