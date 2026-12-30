"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, Clock, LogOut, RefreshCw, Send } from "lucide-react";
import { apiFetch } from "@/lib/auth";
import { useAppContext } from "@/context/AppContext";
import { getDefaultHref } from "@/lib/navigation";
import type { DevInsights, RoadmapStage } from "@/lib/server/dev-data";

const STAGES: RoadmapStage[] = ["new_idea", "under_review", "building_next", "shipped"];
const STAGE_LABEL: Record<RoadmapStage, string> = {
  new_idea: "New Idea",
  under_review: "Under Review",
  building_next: "Building Next",
  shipped: "Shipped",
};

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

const rwf = (n: number) => `${Math.round(Number(n) || 0).toLocaleString("en-US")} RWF`;

export default function DevConsolePage() {
  const router = useRouter();
  const { activeUser, role, isLoadingUsers, logout } = useAppContext();
  const [insights, setInsights] = useState<DevInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyTicket, setBusyTicket] = useState<string | null>(null);
  const [busyFlag, setBusyFlag] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});
  const [heartbeat, setHeartbeat] = useState<string>("");

  useEffect(() => {
    if (isLoadingUsers) return;
    if (!activeUser) {
      router.replace("/kyc?mode=login&next=%2Fdev");
      return;
    }
    if (role !== "developer" && role !== "super_admin") router.replace(getDefaultHref(role));
  }, [activeUser, role, isLoadingUsers, router]);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DevInsights>("/api/dev/insights", { cache: "no-store" });
      setInsights(res);
      setHeartbeat(new Date().toISOString());
      setReplyDraft(Object.fromEntries(res.tickets.map((tk) => [tk.id, tk.admin_reply ?? ""])));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load developer telemetry.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeUser || (role !== "developer" && role !== "super_admin")) return;
    let mounted = true;
    void Promise.resolve().then(() => (mounted ? load() : undefined));
    // The console keeps a live pulse on the system every 15 seconds, even when you are far away.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 15_000);
    const onFocus = () => void load(true);
    window.addEventListener("focus", onFocus);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [activeUser, role, load]);

  const patchTicket = async (id: string, patch: { roadmap_stage?: RoadmapStage; admin_reply?: string }) => {
    setBusyTicket(id);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/dev/tickets/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await load(true);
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
      await load(true);
      setNotice(`${FLAG_TITLES[key]?.title ?? key} is now ${is_enabled ? "ON" : "OFF"} live — no redeploy required.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not toggle feature flag.");
    } finally {
      setBusyFlag(null);
    }
  };

  const telemetry = insights?.telemetry;
  const flow = insights?.flow;
  const system = insights?.system;

  return (
    <div className="min-h-screen bg-white text-[#0A0A0A]" style={{ fontFamily: "var(--font-inter), sans-serif" }}>
      {/* Monochrome executive masthead */}
      <header className="border-b-2 border-[#0A0A0A] bg-[#0A0A0A] text-white">
        <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <div>
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.28em] text-neutral-400">INZUTRUST LTD · KIGALI</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">Developer Console</h1>
            <p className="mt-1 text-xs text-neutral-300">Live technical pulse, user base, money flow and system health — black &amp; white edition.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/30 px-3 py-1.5 font-mono text-[0.65rem] uppercase tracking-wider">
              <span className="relative inline-flex h-2 w-2 rounded-full bg-white">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-60" />
              </span>
              Live heartbeat
            </span>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white hover:text-[#0A0A0A]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white hover:text-[#0A0A0A]"
            >
              Executive Admin <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => { logout(); router.push("/"); }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#0A0A0A] hover:bg-neutral-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
        <div className="border-t border-white/15">
          <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-2 px-5 py-2 font-mono text-[0.65rem] uppercase tracking-wider text-neutral-300 sm:px-8">
            <span>{telemetry?.supabase.status === "live" ? "Supabase connected" : "Supabase check pending"} · {telemetry?.supabase.latency_ms ?? "-"} ms · auto-refresh 15s</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3 w-3" />
              {heartbeat ? `${heartbeat.replace("T", " ").slice(0, 19)} UTC` : "Syncing…"}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-8 px-5 py-7 sm:px-8">
        {error && (
          <div role="alert" className="border border-[#0A0A0A] bg-neutral-100 px-4 py-3 text-xs font-semibold text-[#0A0A0A]">
            Error: {error}
          </div>
        )}
        {notice && <p className="border border-[#0A0A0A] px-4 py-2 text-xs font-semibold">{notice}</p>}

        {loading && !insights ? (
          <p className="py-20 text-center font-mono text-xs uppercase tracking-widest text-neutral-600">Reading live system state…</p>
        ) : insights && flow && system && telemetry && (
          <>
            {/* Top metrics */}
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric label="Users in the system" value={String(system.users_total)} hint="Live users table" inverted />
              <Metric label="Transactions" value={String(flow.total_payments + system.table_counts.find((t) => t.table === "passport_checks")!.rows + system.table_counts.find((t) => t.table === "bank_integrity_checks")!.rows)} hint="Payments + screening + bank checks" />
              <Metric label="Money earned" value={rwf(flow.platform_earned_rwf)} hint="Verified platform fees" />
              <Metric label="Supabase latency" value={`${telemetry.supabase.latency_ms} ms`} hint={telemetry.supabase.status.toUpperCase()} />
            </section>

            {/* Money flow */}
            <section className="border border-[#0A0A0A] p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-neutral-300 pb-3">
                <div>
                  <h2 className="font-display text-lg font-extrabold tracking-tight">01 · Money Flow — Where It Goes</h2>
                  <p className="mt-1 text-xs text-neutral-600">Live ledger totals from Supabase. No estimates, no placeholder figures.</p>
                </div>
                <span className="font-mono text-[0.65rem] uppercase tracking-wider text-neutral-600">Generated {insights.generatedAt.replace("T", " ").slice(0, 19)} UTC</span>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <FlowRow label="Verified rent volume" value={rwf(flow.verified_rent_volume_rwf)} primary />
                <FlowRow label="Platform earnings (total)" value={rwf(flow.platform_earned_rwf)} primary />
                <FlowRow label="Rent verification fees" value={rwf(flow.payment_fees_rwf)} hint={`${flow.verified_payments} verified payments`} />
                <FlowRow label="Tenant screening fees" value={rwf(flow.tenant_check_fees_rwf)} />
                <FlowRow label="Bank integrity fees" value={rwf(flow.bank_check_fees_rwf)} />
                <FlowRow label="Awaiting owner confirmation" value={rwf(flow.pending_confirmation_rwf)} hint={`${flow.pending_count} pending · held, not yet earned`} />
                <FlowRow label="Payment records" value={String(flow.total_payments)} />
                <FlowRow label="Routes / checks split" value={`${flow.verified_payments}/${flow.total_payments}`} hint="Verified of total payments" />
              </div>
              <div className="mt-6 border-t border-neutral-300 pt-5">
                <h3 className="text-xs font-bold uppercase tracking-wider">Daily earnings &amp; transactions · last 14 days</h3>
                <DevBarChart points={flow.daily} />
              </div>
            </section>

            {/* System life: tables + real-time activity */}
            <section className="grid gap-5 lg:grid-cols-2">
              <div className="border border-[#0A0A0A] p-5 sm:p-6">
                <h2 className="font-display text-lg font-extrabold tracking-tight">02 · System Life — Live Tables</h2>
                <p className="mt-1 text-xs text-neutral-600">Exact row counts across the production schema, plus active leases and average trust score.</p>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {system.table_counts.map((t) => (
                    <div key={t.table} className="border border-neutral-300 px-3 py-2">
                      <p className="truncate font-mono text-[0.62rem] uppercase tracking-wider text-neutral-600">{t.table}</p>
                      <p className="mt-1 font-display text-xl font-extrabold">{t.rows.toLocaleString("en-US")}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-neutral-300 pt-3 text-xs sm:grid-cols-4">
                  <div><span className="text-neutral-600">Active leases</span><p className="mt-0.5 font-bold">{system.active_leases}</p></div>
                  <div><span className="text-neutral-600">Properties</span><p className="mt-0.5 font-bold">{system.properties_total}</p></div>
                  <div><span className="text-neutral-600">Units</span><p className="mt-0.5 font-bold">{system.units_total}</p></div>
                  <div><span className="text-neutral-600">Avg trust</span><p className="mt-0.5 font-bold">{system.trust_avg}/100</p></div>
                </div>
                <div className="mt-4 border-t border-neutral-300 pt-3">
                  <p className="text-[0.65rem] font-bold uppercase tracking-wider text-neutral-600">Users by role</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {system.users_by_role.map((r) => (
                      <span key={r.role} className="border border-[#0A0A0A] bg-neutral-100 px-2.5 py-1 font-mono text-[0.68rem] font-semibold">
                        {r.role}: {r.count}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border border-[#0A0A0A] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 border-b border-neutral-300 pb-3">
                  <h2 className="font-display text-lg font-extrabold tracking-tight">03 · Everyday System Activity</h2>
                  <Activity className="h-4 w-4" />
                </div>
                <p className="mt-1 text-xs text-neutral-600">Latest real events from users, payments, leases, checks and tickets — refreshed every 15 seconds.</p>
                <div className="mt-3 max-h-[430px] divide-y divide-neutral-200 overflow-y-auto">
                  {system.activity.length ? system.activity.map((ev, i) => (
                    <div key={`${ev.kind}-${ev.at}-${i}`} className="flex items-start gap-3 py-2.5">
                      <span className="mt-0.5 shrink-0 border border-[#0A0A0A] bg-[#0A0A0A] px-1.5 py-0.5 font-mono text-[0.58rem] font-bold uppercase tracking-wider text-white">
                        {ev.kind}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#0A0A0A]">{ev.title}</p>
                        <p className="mt-0.5 truncate font-mono text-[0.65rem] text-neutral-600">{ev.detail}</p>
                      </div>
                      <span className="shrink-0 font-mono text-[0.6rem] text-neutral-500">{String(ev.at).replace("T", " ").slice(5, 16)}</span>
                    </div>
                  )) : (
                    <p className="py-6 text-xs text-neutral-600">No recorded events yet.</p>
                  )}
                </div>
              </div>
            </section>

            {/* System health & telemetry */}
            <section className="border border-[#0A0A0A] p-5 sm:p-6">
              <h2 className="font-display text-lg font-extrabold tracking-tight">04 · System Health &amp; Telemetry</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <HealthCard title="Supabase" status={telemetry.supabase.status.toUpperCase()} detail={`${telemetry.supabase.latency_ms} ms ping · Live REST`} ok={telemetry.supabase.status === "live"} />
                <HealthCard title="SMS / OTP Gateway" status={telemetry.smsGateway.status.toUpperCase()} detail={`${telemetry.smsGateway.provider} · ${telemetry.smsGateway.otp_mode}`} ok />
                <HealthCard title="Payment Split Rails" status={telemetry.paymentSplitRails.status.toUpperCase()} detail={`${telemetry.paymentSplitRails.verified_payments} verified · ${rwf(telemetry.paymentSplitRails.fee_volume_rwf)} fees`} ok={telemetry.paymentSplitRails.status === "live"} />
                <HealthCard title="USSD *801*909#" status={telemetry.ussdHandler.status.toUpperCase()} detail={`Service code ${telemetry.ussdHandler.service_code_configured ? "set" : "unset"} · Menu ${telemetry.ussdHandler.menu_enabled ? "on" : "off"}`} ok={telemetry.ussdHandler.status !== "disabled"} />
              </div>
              <div className="mt-4 grid gap-4 border-t border-neutral-300 pt-4 lg:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider">Language distribution · users.preferred_lang</p>
                  <div className="mt-3 flex h-3 w-full overflow-hidden border border-[#0A0A0A]">
                    {telemetry.languages.map((l, i) => (
                      <span key={l.key} style={{ width: `${l.percent}%`, background: ["#0A0A0A", "#737373", "#A3A3A3", "#D4D4D4"][i] }} title={`${l.key}: ${l.count}`} />
                    ))}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {telemetry.languages.map((l, i) => (
                      <div key={l.key} className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[0.65rem]">
                          <span className="h-2 w-2 border border-[#0A0A0A]" style={{ background: ["#0A0A0A", "#737373", "#A3A3A3", "#D4D4D4"][i] }} />
                          {l.key}
                        </span>
                        <span className="font-bold">{l.percent}% ({l.count})</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider">Diagnostic log</p>
                  <p className="mt-2 font-mono text-[0.68rem] text-neutral-700">
                    Feature flag store: {insights.flagSource} · Supabase errors: {insights.errors.length}
                  </p>
                  {insights.errors.length ? (
                    <ul className="mt-2 max-h-24 space-y-1 overflow-y-auto font-mono text-[0.65rem] text-[#0A0A0A]">
                      {insights.errors.map((e, i) => <li key={i} className="border border-neutral-300 px-2 py-1">{e}</li>)}
                    </ul>
                  ) : (
                    <p className="mt-2 border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 font-mono text-[0.65rem]">No database errors reported on this poll.</p>
                  )}
                </div>
              </div>
            </section>

            {/* Feature flags */}
            <section className="border border-[#0A0A0A] p-5 sm:p-6">
              <h2 className="font-display text-lg font-extrabold tracking-tight">05 · Live Feature Flags</h2>
              <p className="mt-1 text-xs text-neutral-600">Switch live behaviour without a redeploy. Enforced by registration, navigation and the USSD webhook.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {insights.flags.map((flag) => (
                  <div key={flag.key} className="border border-neutral-300 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-[0.65rem] uppercase tracking-wider text-neutral-600">{flag.key}</p>
                        <p className="mt-1 text-sm font-bold">{FLAG_TITLES[flag.key]?.title ?? flag.label}</p>
                        <p className="mt-1 text-xs text-neutral-600">{FLAG_TITLES[flag.key]?.hint ?? flag.description}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={flag.is_enabled}
                        aria-label={`Toggle ${flag.key}`}
                        disabled={busyFlag === flag.key}
                        onClick={() => void toggleFlag(flag.key, !flag.is_enabled)}
                        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center border border-[#0A0A0A] transition-colors disabled:opacity-50 ${flag.is_enabled ? "bg-[#0A0A0A]" : "bg-white"}`}
                      >
                        <span className={`inline-block h-4 w-4 transform transition-transform ${flag.is_enabled ? "translate-x-6 bg-white" : "translate-x-1 bg-[#0A0A0A]"}`} />
                      </button>
                    </div>
                    <p className="mt-3 border-t border-neutral-200 pt-2 font-mono text-[0.62rem] text-neutral-600">
                      {flag.is_enabled ? "ON" : "OFF"} · {flag.source}
                      {flag.updated_at ? ` · ${flag.updated_at.slice(0, 16).replace("T", " ")} UTC` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Voice of the User */}
            <section className="border border-[#0A0A0A] p-5 sm:p-6">
              <h2 className="font-display text-lg font-extrabold tracking-tight">06 · Voice of the User</h2>
              <p className="mt-1 text-xs text-neutral-600">
                Strictly <code className="bg-neutral-100 px-1 font-mono">suggestion</code> and{" "}
                <code className="bg-neutral-100 px-1 font-mono">product_question</code> from{" "}
                <code className="bg-neutral-100 px-1 font-mono">support_tickets</code>. Payment issues and Trust Score disputes remain with Help Desk.
              </p>
              {!insights.tickets.length ? (
                <p className="mt-4 border border-dashed border-neutral-400 p-4 text-xs text-neutral-600">
                  No user suggestions or product questions yet. When submitted in Settings, they appear here immediately.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {insights.tickets.map((tk) => (
                    <article key={tk.id} className="border border-neutral-300 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="border border-[#0A0A0A] bg-[#0A0A0A] px-2 py-0.5 font-mono text-[0.6rem] font-bold uppercase tracking-wider text-white">
                              {tk.category === "suggestion" ? "Suggestion" : "Product Question"}
                            </span>
                            <span className="font-mono text-[0.65rem] text-neutral-600">{tk.ticket_code} · {tk.created_at.slice(0, 10)}</span>
                          </div>
                          <h3 className="mt-2 text-sm font-bold">{tk.subject}</h3>
                          {tk.description && <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-neutral-700">{tk.description}</p>}
                        </div>
                        <label className="w-full sm:w-44">
                          <span className="mb-1 block text-[0.62rem] font-bold uppercase tracking-wider text-neutral-600">Roadmap Stage</span>
                          <select
                            value={tk.roadmap_stage}
                            disabled={busyTicket === tk.id}
                            onChange={(e) => void patchTicket(tk.id, { roadmap_stage: e.target.value as RoadmapStage })}
                            className="w-full border border-[#0A0A0A] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A0A0A]"
                          >
                            {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
                          </select>
                        </label>
                      </div>
                      <div className="mt-3 border-t border-neutral-200 pt-3">
                        <label htmlFor={`reply-${tk.id}`} className="mb-1 block text-[0.62rem] font-bold uppercase tracking-wider text-neutral-600">
                          Developer Response
                        </label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            id={`reply-${tk.id}`}
                            value={replyDraft[tk.id] ?? ""}
                            onChange={(e) => setReplyDraft((d) => ({ ...d, [tk.id]: e.target.value }))}
                            placeholder="Write a public response for this user…"
                            className="flex-1 border border-neutral-300 bg-white px-3 py-2 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={busyTicket === tk.id || (replyDraft[tk.id] ?? "").trim() === (tk.admin_reply ?? "").trim()}
                            onClick={() => void patchTicket(tk.id, { admin_reply: replyDraft[tk.id] ?? "" })}
                            className="inline-flex items-center justify-center gap-1.5 border border-[#0A0A0A] bg-[#0A0A0A] px-3 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-40"
                          >
                            <Send className="h-3 w-3" />
                            Save Response
                          </button>
                        </div>
                        {tk.admin_reply && <p className="mt-2 text-[0.7rem] text-neutral-700">Saved response: {tk.admin_reply}</p>}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
      <footer className="border-t border-neutral-300 bg-neutral-50">
        <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-2 px-5 py-4 font-mono text-[0.65rem] uppercase tracking-wider text-neutral-600 sm:px-8">
          <span>INZUTRUST LTD · Developer Console · Law N° 058/2021</span>
          <span>Live Supabase feed · 15s heartbeat</span>
        </div>
      </footer>
    </div>
  );
}

function Metric({ label, value, hint, inverted = false }: { label: string; value: string; hint?: string; inverted?: boolean }) {
  return (
    <div className={`border border-[#0A0A0A] px-4 py-4 ${inverted ? "bg-[#0A0A0A] text-white" : "bg-white text-[#0A0A0A]"}`}>
      <p className={`text-[0.65rem] font-bold uppercase tracking-wider ${inverted ? "text-neutral-300" : "text-neutral-600"}`}>{label}</p>
      <p className="mt-2 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{value}</p>
      {hint && <p className={`mt-1 text-[0.68rem] ${inverted ? "text-neutral-400" : "text-neutral-600"}`}>{hint}</p>}
    </div>
  );
}

function FlowRow({ label, value, hint, primary = false }: { label: string; value: string; hint?: string; primary?: boolean }) {
  return (
    <div className={`border px-3 py-3 ${primary ? "border-[#0A0A0A] bg-[#0A0A0A] text-white" : "border-neutral-300 bg-white text-[#0A0A0A]"}`}>
      <p className={`text-[0.65rem] font-bold uppercase tracking-wider ${primary ? "text-neutral-300" : "text-neutral-600"}`}>{label}</p>
      <p className="mt-1 font-display text-lg font-extrabold">{value}</p>
      {hint && <p className={`mt-0.5 text-[0.65rem] ${primary ? "text-neutral-400" : "text-neutral-600"}`}>{hint}</p>}
    </div>
  );
}

function HealthCard({ title, status, detail, ok }: { title: string; status: string; detail: string; ok: boolean }) {
  return (
    <div className="border border-neutral-300 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold">{title}</p>
        <span className={`border border-[#0A0A0A] px-1.5 py-0.5 font-mono text-[0.6rem] font-bold uppercase ${ok ? "bg-[#0A0A0A] text-white" : "bg-white text-[#0A0A0A]"}`}>
          {status}
        </span>
      </div>
      <p className="mt-2 text-[0.7rem] leading-relaxed text-neutral-700">{detail}</p>
    </div>
  );
}

function DevBarChart({ points }: { points: { date: string; earned_rwf: number; transactions: number }[] }) {
  const w = 960;
  const h = 170;
  const pad = { l: 56, r: 12, t: 14, b: 26 };
  const max = Math.max(1, ...points.map((p) => p.earned_rwf));
  const slot = (w - pad.l - pad.r) / Math.max(1, points.length);
  const barW = Math.max(10, Math.min(34, slot * 0.55));
  const y = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const base = y(0);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 h-auto w-full" role="img" aria-label="Daily money earned and transaction counts">
      {[0, 0.5, 1].map((ratio) => (
        <g key={ratio}>
          <line x1={pad.l} x2={w - pad.r} y1={y(max * ratio)} y2={y(max * ratio)} stroke="#D4D4D4" strokeDasharray="3 3" />
          <text x={pad.l - 8} y={y(max * ratio) + 3} textAnchor="end" fontSize="9" fill="#525252" fontFamily="monospace">
            {Math.round(max * ratio).toLocaleString("en-US")}
          </text>
        </g>
      ))}
      {points.map((p, i) => {
        const cx = pad.l + slot * i + slot / 2;
        const top = y(p.earned_rwf);
        return (
          <g key={p.date}>
            <rect x={cx - barW / 2} y={top} width={barW} height={Math.max(1, base - top)} fill={p.earned_rwf > 0 ? "#0A0A0A" : "#D4D4D4"}>
              <title>{`${p.date}: ${rwf(p.earned_rwf)} · ${p.transactions} transactions`}</title>
            </rect>
            <text x={cx} y={h - 7} textAnchor="middle" fontSize="9" fill="#525252" fontFamily="monospace">
              {p.date.slice(5)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
