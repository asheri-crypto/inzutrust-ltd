"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { Download, Globe, LogOut, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/auth";
import { formatRwf } from "@/lib/data";
import { useAppContext } from "@/context/AppContext";
import { getDefaultHref } from "@/lib/navigation";
import { localizeServerError } from "@/lib/server-error-i18n";
import type { AdminOverview } from "@/lib/server/admin-data";

type AdminLang = "kiny" | "eng";
const STORAGE_LANG = "inzutrust:adminLang";

const COPY = {
  kiny: {
    eyebrow: "INZUTRUST LTD · IKIGO CY'UBUYOBOZI BUKURU",
    title: "Imibereho y'Urubuga",
    subtitle: "Abakoresha, ibikorwa byakozwe n'amafaranga yinjijwe — byose biva muri Supabase mu gihe nyacyo.",
    switchLabel: "Ururimi",
    switchHint: "Hitamo Icyinarwanda cyangwa Icyongereza",
    refresh: "Ongeraho amakuru",
    exporting: "Kora PDF…",
    live: "AMAKURU MABYO · IHONGERWA BURI MASEGONDA 15",
    users: "Abakoresha mu Rubuga",
    transactions: "Ibikorwa Byakozwe",
    earned: "Amafaranga Yinjijwe",
    transactionsHint: "Ubwishyu, isuzuma n'igenzura rya banki",
    earnedHint: "Ikiguzi cy'urubuga cyemejwe",
    lineTitle: "Iterambere ry'Imibare (iminsi 14 ishize)",
    lineSubtitle: "Abakoresha bashya n'ibikorwa byakozwe buri munsi",
    lineUsers: "Abakoresha bashya",
    lineTransactions: "Ibikorwa",
    barTitle: "Amafaranga Yinjijwe Buri Munsi (iminsi 14 ishize)",
    barSubtitle: "Ikiguzi cy'ubwishyu, isuzuma n'igenzura rya banki",
    days: "Iminsi",
    amount: "Amafaranga (RWF)",
    generatedAt: "Igihe cyo gupakira",
    loading: "Gupakira imibare y'urubuga…",
    errorTitle: "Ikosa mu gupakira amakuru",
    exportPdf: "Raporo y'Ubuyobozi (PDF)",
    boardExportHint: "PDF ifite QR igenzurwa kuri /verify/[code]",
    signOut: "Sohoka",
    securityTitle: "Ububasha n'Amabanga y'Ubuyobozi",
    securityHint: "Kanda kugira ngo ufungure amabanga yo kwinjira no guhindura ijambo ry'ibanga.",
    bossAccess: "Ipaji y'Umuyobozi Mukuru: /boss/login · Indangamuntu: INZ-BOSS-001 · Kode ijya kuri +250 788 000 001.",
    rotateBossTitle: "Hindura ijambo ry'ibanga ry'Umuyobozi Mukuru",
    currentBoss: "Ijambo rya none",
    newBoss: "Rishya (ibare 12+)",
    save: "Bika",
    saving: "Bika…",
    rotateAdminTitle: "Hindura ijambo ry'ibanga rya The-admin",
    currentAdmin: "Ijambo rya none",
    newAdmin: "Rishya (ibare 8+)",
    bossSaved: "Ijambo ry'Umuyobozi Mukuru ryabitswe neza.",
    adminSaved: "Ijambo rya The-admin ryabitswe neza.",
    pdfTitle: "INZUTRUST BOARD SUMMARY",
    pdfQr: "SCAN TO VERIFY LIVE ON INZUTRUST",
    pdfIssued: "Yakozwe",
    pdfLive: "Amakuru mabyo muri Supabase",
  },
  eng: {
    eyebrow: "INZUTRUST LTD · EXECUTIVE ADMIN PORTAL",
    title: "Platform Overview",
    subtitle: "Users, transactions completed and money earned — every figure computed live from Supabase.",
    switchLabel: "Language",
    switchHint: "Choose Kinyarwanda or English",
    refresh: "Refresh live data",
    exporting: "Building PDF…",
    live: "LIVE DATA · AUTO-REFRESHES EVERY 15 SECONDS",
    users: "Users in the System",
    transactions: "Transactions Completed",
    earned: "Money Earned",
    transactionsHint: "Payments, tenant checks & bank checks",
    earnedHint: "Verified platform fees only",
    lineTitle: "Platform Progress (last 14 days)",
    lineSubtitle: "New users and transactions recorded each day",
    lineUsers: "New users",
    lineTransactions: "Transactions",
    barTitle: "Daily Earnings (last 14 days)",
    barSubtitle: "Payment, screening and bank integrity fees",
    days: "Days",
    amount: "Amount (RWF)",
    generatedAt: "Generated at",
    loading: "Loading live platform metrics…",
    errorTitle: "Failed to load live data",
    exportPdf: "Board Summary (PDF)",
    boardExportHint: "PDF QR resolves live at /verify/[code]",
    signOut: "Sign out",
    securityTitle: "Executive Access & Credentials",
    securityHint: "Expand for private access details and password rotation.",
    bossAccess: "Managing Director sign-in: /boss/login · Executive ID: INZ-BOSS-001 · OTP to +250 788 000 001.",
    rotateBossTitle: "Change Managing Director passphrase",
    currentBoss: "Current",
    newBoss: "New (12+ chars)",
    save: "Save",
    saving: "Saving…",
    rotateAdminTitle: "Change The-admin password",
    currentAdmin: "Current",
    newAdmin: "New (8+ chars)",
    bossSaved: "Managing Director passphrase updated.",
    adminSaved: "The-admin password updated.",
    pdfTitle: "INZUTRUST BOARD SUMMARY",
    pdfQr: "SCAN TO VERIFY LIVE ON INZUTRUST",
    pdfIssued: "Issued",
    pdfLive: "Live Supabase record",
  },
} as const;

function LanguageSwitcher({ lang, onChange, label }: { lang: AdminLang; onChange: (next: AdminLang) => void; label: string }) {
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-[#0F172A]/15 bg-white/10 p-1">
      <Globe className="ml-1.5 h-3.5 w-3.5 text-[#FCD34D]" />
      <span className="px-1 text-[0.65rem] font-semibold uppercase tracking-wider text-slate-300">{label}</span>
      {(["kiny", "eng"] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => onChange(code)}
          aria-pressed={lang === code}
          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
            lang === code ? "bg-[#D97706] text-white" : "text-slate-300 hover:bg-white/10"
          }`}
        >
          {code === "kiny" ? "KIN" : "ENG"}
        </button>
      ))}
    </div>
  );
}

export default function AdminPortalPage() {
  const router = useRouter();
  const { activeUser, role, isLoadingUsers, logout } = useAppContext();
  const [adminLang, setAdminLang] = useState<AdminLang>("kiny");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [currentBoss, setCurrentBoss] = useState("");
  const [newBoss, setNewBoss] = useState("");
  const [currentAdmin, setCurrentAdmin] = useState("");
  const [newAdmin, setNewAdmin] = useState("");
  const [saving, setSaving] = useState<"boss" | "admin" | null>(null);

  useEffect(() => {
    if (isLoadingUsers) return;
    if (!activeUser) {
      router.replace("/admin/login?next=%2Fadmin");
      return;
    }
    if (role !== "super_admin") router.replace(getDefaultHref(role));
  }, [activeUser, role, isLoadingUsers, router]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const stored = window.localStorage.getItem(STORAGE_LANG);
        if (stored === "kiny" || stored === "eng") setAdminLang(stored);
      } catch { /* ignore */ }
    });
    return () => { active = false; };
  }, []);

  const setLang = (next: AdminLang) => {
    setAdminLang(next);
    try { window.localStorage.setItem(STORAGE_LANG, next); } catch { /* ignore */ }
  };

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminOverview>("/api/admin/overview", { cache: "no-store" });
      setOverview(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load executive metrics.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeUser || role !== "super_admin") return;
    let mounted = true;
    void Promise.resolve().then(() => (mounted ? load() : undefined));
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

  const c = COPY[adminLang];

  const exportBoardPdf = async () => {
    if (!overview) return;
    setExporting(true);
    setError(null);
    try {
      const res = await apiFetch<{ code: string; verifyUrl: string; overview: AdminOverview }>("/api/admin/report", {
        method: "POST",
        body: JSON.stringify({}),
      });
      const data = res.overview;
      const base = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
      const verifyUrl = `${base}${res.verifyUrl}`;
      const qrData = await QRCode.toDataURL(verifyUrl, { width: 180, margin: 1, color: { dark: "#0F172A", light: "#FFFFFF" } });
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const OBS = "#0F172A";
      doc.setFillColor(OBS);
      doc.rect(0, 0, 595, 96, "F");
      doc.setTextColor(248, 250, 252);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(19);
      doc.text("INZUTRUST LTD", 42, 40);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(203, 213, 225);
      doc.text("Kigali, Rwanda  |  Compliant with Law N° 058/2021", 42, 58);
      doc.text(COPY.eng.pdfTitle, 42, 76);
      doc.setTextColor(252, 211, 77);
      doc.setFont("courier", "bold");
      doc.setFontSize(10);
      doc.text(res.code, 553, 40, { align: "right" });

      const row = (label: string, value: string, y: number) => {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139);
        doc.text(label, 42, y);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(OBS);
        doc.text(value, 553, y, { align: "right" });
      };
      row("Users in the system", String(data.series.totals.users), 150);
      row("Transactions completed", String(data.series.totals.transactions), 178);
      row("Platform money earned", formatRwf(data.series.totals.earned_rwf), 206);
      row("Verified rent volume", formatRwf(data.rent.verified_rent_volume_rwf), 234);
      doc.addImage(qrData, "PNG", 42, 690, 62, 62);
      doc.setFontSize(8);
      doc.setFont("courier", "normal");
      doc.setTextColor(100, 116, 139);
      doc.text(COPY.eng.pdfQr, 116, 712);
      doc.text(verifyUrl, 116, 725, { maxWidth: 430 });
      doc.text(`${COPY.eng.pdfIssued} ${data.generatedAt}  |  ${COPY.eng.pdfLive}`, 116, 738);
      doc.save(`INZUTRUST-Board-Summary-${res.code}.pdf`);
      setNotice(c.boardExportHint);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not export board summary PDF.");
    } finally {
      setExporting(false);
    }
  };

  const rotate = async (kind: "boss" | "admin", event: FormEvent) => {
    event.preventDefault();
    setSaving(kind);
    setError(null);
    setNotice(null);
    try {
      if (kind === "boss") {
        await apiFetch("/api/auth/boss-login", {
          method: "PATCH",
          body: JSON.stringify({ current_passphrase: currentBoss, new_passphrase: newBoss }),
        });
        setCurrentBoss("");
        setNewBoss("");
        setNotice(c.bossSaved);
      } else {
        await apiFetch("/api/auth/admin-login", {
          method: "PATCH",
          body: JSON.stringify({ current_password: currentAdmin, new_password: newAdmin }),
        });
        setCurrentAdmin("");
        setNewAdmin("");
        setNotice(c.adminSaved);
      }
    } catch (e) {
      setError(localizeServerError(e instanceof Error ? e.message : "Could not update credentials.", adminLang));
    } finally {
      setSaving(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 text-[#0F172A]">
        <p className="text-sm font-semibold text-slate-500">{c.loading}</p>
      </div>
    );
  }

  const daily = overview?.series.daily ?? [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-6 text-[#0F172A] sm:px-8 lg:px-12">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <section
          className="rounded-2xl p-6 text-[#F8FAFC] shadow-lg sm:p-8"
          style={{ background: "linear-gradient(135deg, #0F172A 0%, #16233B 62%, #0F172A 100%)", borderTop: "3px solid #D97706" }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[0.68rem] uppercase tracking-[0.2em] text-[#FCD34D]">{c.eyebrow}</p>
              <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{c.title}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">{c.subtitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <LanguageSwitcher lang={adminLang} onChange={setLang} label={c.switchLabel} />
              <button
                type="button"
                onClick={() => void load()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#0D9488]" />
                {c.refresh}
              </button>
              <button
                type="button"
                disabled={!overview || exporting}
                onClick={() => void exportBoardPdf()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97706] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#B45309] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting ? c.exporting : c.exportPdf}
              </button>
              <Link
                href="/dev"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white hover:text-[#0F172A]"
              >
                Developer Console →
              </Link>
              <button
                type="button"
                onClick={() => { logout(); router.push("/"); }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                {c.signOut}
              </button>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4 text-[0.68rem] font-mono uppercase tracking-wider text-slate-400">
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0D9488]">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0D9488] opacity-75" />
            </span>
            {c.live}
            {overview && <span className="text-[#FCD34D]">· {c.generatedAt}: {overview.generatedAt.replace("T", " ").slice(0, 19)} UTC</span>}
          </div>
        </section>

        {error && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
            {c.errorTitle}: {error}
          </div>
        )}
        {notice && <p className="rounded-xl border border-[#0D9488]/40 bg-[#CCFBF1]/60 px-4 py-2 text-xs font-semibold text-[#0F766E]">{notice}</p>}

        {overview && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <span className="text-xs font-bold text-slate-600">{c.switchHint}</span>
              <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                <Globe className="ml-1.5 h-3.5 w-3.5 text-[#0D9488]" />
                <span className="px-1 text-[0.65rem] font-semibold uppercase tracking-wider text-slate-500">{c.switchLabel}</span>
                {(["kiny", "eng"] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    aria-pressed={adminLang === code}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                      adminLang === code ? "bg-[#0D9488] text-white" : "text-slate-500 hover:bg-slate-200"
                    }`}
                  >
                    {code === "kiny" ? "KIN" : "ENG"}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Kpi label={c.users} value={overview.series.totals.users.toLocaleString()} accent="teal" />
              <Kpi label={c.transactions} value={overview.series.totals.transactions.toLocaleString()} hint={c.transactionsHint} accent="gold" />
              <Kpi label={c.earned} value={formatRwf(overview.series.totals.earned_rwf)} hint={c.earnedHint} accent="teal" />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-display text-base font-bold text-[#0F172A]">{c.lineTitle}</h2>
                <p className="mt-1 text-xs text-slate-500">{c.lineSubtitle}</p>
                <ProgressLineChart points={daily} usersLabel={c.lineUsers} transactionsLabel={c.lineTransactions} />
              </section>
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-display text-base font-bold text-[#0F172A]">{c.barTitle}</h2>
                <p className="mt-1 text-xs text-slate-500">{c.barSubtitle}</p>
                <EarningsBarChart points={daily} />
              </section>
            </div>

            <details className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <summary className="cursor-pointer text-sm font-bold text-[#0F172A]">{c.securityTitle} — {c.securityHint}</summary>
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 font-mono text-[0.7rem] text-slate-600">{c.bossAccess}</p>
              <div className="mt-4 grid gap-5 lg:grid-cols-2">
                <form onSubmit={(e) => void rotate("boss", e)} className="space-y-2 rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-bold text-[#0F172A]">{c.rotateBossTitle}</p>
                  <div className="flex flex-wrap gap-2">
                    <input type="password" autoComplete="current-password" required value={currentBoss} onChange={(e) => setCurrentBoss(e.target.value)} placeholder={c.currentBoss} className="min-w-[120px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                    <input type="password" autoComplete="new-password" minLength={12} required value={newBoss} onChange={(e) => setNewBoss(e.target.value)} placeholder={c.newBoss} className="min-w-[120px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                    <button type="submit" disabled={saving !== null} className="rounded-lg bg-[#0D9488] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                      {saving === "boss" ? c.saving : c.save}
                    </button>
                  </div>
                </form>
                <form onSubmit={(e) => void rotate("admin", e)} className="space-y-2 rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-bold text-[#0F172A]">{c.rotateAdminTitle}</p>
                  <div className="flex flex-wrap gap-2">
                    <input type="password" autoComplete="current-password" required value={currentAdmin} onChange={(e) => setCurrentAdmin(e.target.value)} placeholder={c.currentAdmin} className="min-w-[120px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                    <input type="password" autoComplete="new-password" minLength={8} required value={newAdmin} onChange={(e) => setNewAdmin(e.target.value)} placeholder={c.newAdmin} className="min-w-[120px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                    <button type="submit" disabled={saving !== null} className="rounded-lg bg-[#D97706] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                      {saving === "admin" ? c.saving : c.save}
                    </button>
                  </div>
                </form>
              </div>
            </details>
          </>
        )}
      </div>
    </div>
  );
}

function Kpi({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent: "teal" | "gold" }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-[0.7rem] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-3 font-display text-3xl font-extrabold tracking-tight ${accent === "gold" ? "text-[#D97706]" : "text-[#0D9488]"}`}>
        {value}
      </p>
      {hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function ProgressLineChart({ points, usersLabel, transactionsLabel }: {
  points: { date: string; new_users: number; transactions: number; earned_rwf: number }[];
  usersLabel: string;
  transactionsLabel: string;
}) {
  const w = 560;
  const h = 210;
  const pad = { l: 36, r: 14, t: 16, b: 30 };
  const max = Math.max(1, ...points.flatMap((p) => [p.new_users, p.transactions]));
  const x = (i: number) => pad.l + (points.length > 1 ? (i / (points.length - 1)) * (w - pad.l - pad.r) : 0);
  const y = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const path = (key: "new_users" | "transactions") =>
    points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");

  return (
    <div className="mt-4">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label={`${usersLabel} / ${transactionsLabel}`}>
        {[0, 0.5, 1].map((ratio) => (
          <g key={ratio}>
            <line x1={pad.l} x2={w - pad.r} y1={y(max * ratio)} y2={y(max * ratio)} stroke="#E2E8F0" strokeDasharray="3 3" />
            <text x={pad.l - 6} y={y(max * ratio) + 3} textAnchor="end" fontSize="9" fill="#64748B" fontFamily="monospace">
              {Math.round(max * ratio)}
            </text>
          </g>
        ))}
        <path d={path("transactions")} fill="none" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d={path("new_users")} fill="none" stroke="#0D9488" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={p.date}>
            <circle cx={x(i)} cy={y(p.transactions)} r="3" fill="#D97706"><title>{`${p.date}: ${p.transactions} ${transactionsLabel}`}</title></circle>
            <circle cx={x(i)} cy={y(p.new_users)} r="3" fill="#0D9488"><title>{`${p.date}: ${p.new_users} ${usersLabel}`}</title></circle>
            {i % 3 === 0 && (
              <text x={x(i)} y={h - 8} textAnchor="middle" fontSize="9" fill="#64748B" fontFamily="monospace">
                {p.date.slice(5)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-xs font-semibold text-slate-600">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#0D9488]" />{usersLabel}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />{transactionsLabel}</span>
      </div>
    </div>
  );
}

function EarningsBarChart({ points }: { points: { date: string; earned_rwf: number }[] }) {
  const w = 560;
  const h = 210;
  const pad = { l: 46, r: 14, t: 16, b: 30 };
  const max = Math.max(1, ...points.map((p) => p.earned_rwf));
  const slot = (w - pad.l - pad.r) / Math.max(1, points.length);
  const barW = Math.max(8, Math.min(26, slot * 0.62));
  const y = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const base = y(0);

  return (
    <div className="mt-4">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="Daily platform earnings in RWF">
        {[0, 0.5, 1].map((ratio) => (
          <g key={ratio}>
            <line x1={pad.l} x2={w - pad.r} y1={y(max * ratio)} y2={y(max * ratio)} stroke="#E2E8F0" strokeDasharray="3 3" />
            <text x={pad.l - 6} y={y(max * ratio) + 3} textAnchor="end" fontSize="9" fill="#64748B" fontFamily="monospace">
              {Math.round(max * ratio).toLocaleString()}
            </text>
          </g>
        ))}
        {points.map((p, i) => {
          const cx = pad.l + slot * i + slot / 2;
          const top = y(p.earned_rwf);
          return (
            <g key={p.date}>
              <rect x={cx - barW / 2} y={top} width={barW} height={Math.max(1, base - top)} rx="3" fill={p.earned_rwf > 0 ? "#0D9488" : "#CBD5E1"}>
                <title>{`${p.date}: ${formatRwf(p.earned_rwf)}`}</title>
              </rect>
              {i % 3 === 0 && (
                <text x={cx} y={h - 8} textAnchor="middle" fontSize="9" fill="#64748B" fontFamily="monospace">
                  {p.date.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
