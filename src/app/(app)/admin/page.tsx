"use client";

import { useCallback, useEffect, useState } from "react";
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { Database, Download, Globe, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/auth";
import { formatRwf } from "@/lib/data";
import { localizeServerError } from "@/lib/server-error-i18n";
import type { AdminOverview } from "@/lib/server/admin-data";
import { ErrorBanner, LoadingState } from "@/components/ProductionUI";

type AdminLang = "kiny" | "eng";

const COPY = {
  kiny: {
    eyebrow: "GICE CY'UBUYOBOZI BUKURU · INZUTRUST LTD",
    title: "Ikigo cy'Ubuyobozi Bukuru",
    subtitle: "Imibare yose ituruka muri Supabase ku buryo bwuzuye: abakoresha, umutungo, ubukode, ibicuruzwa n'amanota y'ubwizerwe.",
    switchLabel: "Ururimi",
    switchHint: "Hitamo Icyinarwanda cyangwa Icyongereza",
    refresh: "Ongeraho amakuru",
    exportPdf: "Ohereza Raporo y'Ubuyobozi (PDF)",
    exporting: "Kora PDF…",
    liveData: "AMAKURU MABYO MURI SUPABASE",
    userSplit: "Abakoresha n'Inshingano",
    tenants: "Abapangayi",
    residentialLandlords: "Ba nyir'inzu z'abatuye",
    commercialOwners: "Ba nyir'amaduka n'ama plaza",
    bankPartners: "Banki n'abatanga inguzanyo",
    portfolio: "Umutungo n'Amaduka",
    totalProperties: "Inzu n'amaduka yose",
    residential: "Inzu z'abatuye",
    commercial: "Amaduka n'ama plaza",
    units: "Ibinginzo byose",
    shops: "Amaduka y'ubucuruzi",
    rentVolume: "Ubukode bwemejwe",
    verifiedPayments: "Ubwishyu bwemejwe",
    platformRevenue: "Inyungu y'Urubuga",
    revenueBreakdown: "Incamake y'ibicuruzwa by'urubuga",
    paymentFees: "Ikiguzi cyo kwemeza ubwishyu",
    tenantChecks: "Isuzuma ry'umupangayi",
    bankChecks: "Igenzura rya banki",
    each: "kuri buri kimwe",
    districtTitle: "Umutungo mu Turere twa Kigali",
    district: "Umujyi / Akarere",
    districtResidential: "Inzu z'abatuye",
    districtCommercial: "Ama plaza",
    districtUnits: "Ibinginzo",
    districtShops: "Amaduka",
    trustTitle: "Amanota y'Ubwizerwe n'Isoko",
    averageScore: "Impuzandengo y'Amanota mu Mujyi",
    scoredUsers: "Abafite amanota",
    tierDistribution: "Ibyiciro by'Amanota y'Ubwizerwe",
    gold: "Zahabu",
    silver: "Ifeza",
    bronze: "Umuringa",
    highRisk: "Ibirishe byinshi",
    bankCertificates: "Icyemezo cy'Ubunyangamugayo ku Nguzanyo",
    partnersTitle: "Abafatanyabikorwa b'Imari",
    partner: "Ikigo",
    partnerType: "Ubwoko",
    partnerBranch: "Ishami",
    partnerStatus: "Imimerere",
    partnerAction: "Igikorwa",
    verifyPartner: "Emeza Umufatanyabikorwa",
    revokePartner: "Hagaritswe",
    verified: "Byemejwe",
    unverified: "Ntibiramenyekana",
    noPartners: "Nta bigo by'imari byanditswe muri Supabase. Iyo byongeweho, ubwo buryo bwo kwemeza buraboneka hano.",
    loading: "Gupakira imibare y'ubuyobozi…",
    errorTitle: "Ikosa mu gupakira amakuru",
    generatedAt: "Igihe cyo gupakira",
    pdfTitle: "INZUTRUST BOARD SUMMARY",
    pdfUsers: "Abakoresha",
    pdfProperties: "Umutungo",
    pdfRevenue: "Inyungu y'urubuga",
    pdfTrust: "Impuzandengo y'amanota",
    pdfQr: "SCAN TO VERIFY LIVE ON INZUTRUST",
    pdfIssued: "Yakozwe",
    pdfLive: "Amakuru mabyo muri Supabase",
    boardExportHint: "PDF yose ifite QR igenzurwa ku rupapuro rwa /verify/[code]",
    privateAccessTitle: "Ububasha bwihariye bw'Umuyobozi Mukuru",
    privateAccessBody: "Ipaji yihariye yo kwinjiraho: /boss/login · Indangamuntu: INZ-BOSS-001 · Kode y'ubwemezi ijya kuri +250 788 000 001.",
    rotateTitle: "Hindura ijambo ry'ibanga ryihariye",
    currentPassphrase: "Ijambo ry'ibanga rya none",
    newPassphrase: "Ijambo ry'ibanga rishya (ibare 12 cyangwa byinshi)",
    rotate: "Bika ijambo rishya",
    rotating: "Bika…",
    rotateSuccess: "Ijambo ry'ibanga rishya ryabitswe neza muri Supabase.",
    adminPasswordTitle: "Hindura ijambo ry'ibanga rya The-admin",
    adminPasswordBody: "The-admin yinjira kuri /admin/login ifite izina The-admin n'ijambo ry'ibanga. Igihe cyo kwinjira ntikigira umupaka kugeza usohotse.",
    adminCurrentPassword: "Ijambo ry'ibanga rya none",
    adminNewPassword: "Ijambo ry'ibanga rishya (ibare 8 cyangwa byinshi)",
    adminPasswordSaved: "Ijambo ry'ibanga rya The-admin ryahinduwe neza.",
    autoRefresh: "Ihongerwa buri masegonda 15",
    liveNow: "AMAKURU MABYO · AHORA AHINDUKA",
  },
  eng: {
    eyebrow: "EXECUTIVE ADMIN CONSOLE · INZUTRUST LTD",
    title: "Executive Admin Portal",
    subtitle: "Every metric is computed live from Supabase: users, property portfolio, rent volume, platform revenue and citywide trust.",
    switchLabel: "Language",
    switchHint: "Choose Kinyarwanda or English",
    refresh: "Refresh live data",
    exportPdf: "Export Board Summary PDF",
    exporting: "Building PDF…",
    liveData: "LIVE SUPABASE DATA",
    userSplit: "Users & Role Split",
    tenants: "Tenants",
    residentialLandlords: "Residential Landlords",
    commercialOwners: "Commercial Plaza Owners",
    bankPartners: "Bank Partners",
    portfolio: "Properties & Shops",
    totalProperties: "Total Properties",
    residential: "Residential",
    commercial: "Commercial Plazas",
    units: "Total Units",
    shops: "Retail Shops",
    rentVolume: "Verified Rent Volume",
    verifiedPayments: "Verified payments",
    platformRevenue: "Platform Revenue",
    revenueBreakdown: "Itemized Platform Revenue",
    paymentFees: "Rent payment fees",
    tenantChecks: "Tenant screening checks",
    bankChecks: "Bank integrity checks",
    each: "each",
    districtTitle: "Kigali District Coverage",
    district: "District",
    districtResidential: "Residential",
    districtCommercial: "Plazas",
    districtUnits: "Units",
    districtShops: "Shops",
    trustTitle: "Trust & Market Metrics",
    averageScore: "Citywide Average Trust Score",
    scoredUsers: "Scored users",
    tierDistribution: "Trust Tier Distribution",
    gold: "Gold",
    silver: "Silver",
    bronze: "Bronze",
    highRisk: "High Risk",
    bankCertificates: "Bank Loan Integrity Certificates",
    partnersTitle: "Financial Institution Partners",
    partner: "Institution",
    partnerType: "Type",
    partnerBranch: "Branch",
    partnerStatus: "Status",
    partnerAction: "Action",
    verifyPartner: "Verify Partner",
    revokePartner: "Revoke Verification",
    verified: "Verified",
    unverified: "Unverified",
    noPartners: "No financial institution partners are registered in Supabase. Verification controls appear here as soon as partners are added.",
    loading: "Loading executive metrics…",
    errorTitle: "Failed to load live data",
    generatedAt: "Generated at",
    pdfTitle: "INZUTRUST BOARD SUMMARY",
    pdfUsers: "Users",
    pdfProperties: "Properties",
    pdfRevenue: "Platform revenue",
    pdfTrust: "Avg Trust Score",
    pdfQr: "SCAN TO VERIFY LIVE ON INZUTRUST",
    pdfIssued: "Issued",
    pdfLive: "Live Supabase record",
    boardExportHint: "Every PDF QR resolves live at /verify/[code]",
    privateAccessTitle: "Private Managing Director Access",
    privateAccessBody: "Your own sign-in page: /boss/login · Executive ID: INZ-BOSS-001 · Verification code goes to +250 788 000 001.",
    rotateTitle: "Change your personal passphrase",
    currentPassphrase: "Current passphrase",
    newPassphrase: "New passphrase (12+ characters)",
    rotate: "Save new passphrase",
    rotating: "Saving…",
    rotateSuccess: "Your new passphrase has been saved securely in Supabase.",
    adminPasswordTitle: "Change The-admin password",
    adminPasswordBody: "The-admin signs in at /admin/login with username The-admin and a password. The session stays active until explicit logout.",
    adminCurrentPassword: "Current password",
    adminNewPassword: "New password (8+ characters)",
    adminPasswordSaved: "The-admin password updated successfully.",
    autoRefresh: "Auto-refreshes every 15 seconds",
    liveNow: "LIVE DATA · AUTO-UPDATING",
  },
} as const;

const STORAGE_LANG = "inzutrust:adminLang";

function LanguageSwitcher({ lang, onChange, label, placement }: {
  lang: AdminLang;
  onChange: (next: AdminLang) => void;
  label: string;
  placement: "top" | "metrics";
}) {
  return (
    <div className={`inline-flex items-center gap-1 rounded-xl border p-1 ${placement === "top" ? "border-[#D97706]/40 bg-white/5" : "border-line bg-surface-muted"}`}>
      <Globe className={`ml-1.5 h-3.5 w-3.5 ${placement === "top" ? "text-[#FCD34D]" : "text-emerald-trust"}`} />
      <span className={`px-1 text-[0.65rem] font-semibold uppercase tracking-wider ${placement === "top" ? "text-slate-300" : "text-ink-muted"}`}>
        {label}
      </span>
      {(["kiny", "eng"] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => onChange(code)}
          aria-pressed={lang === code}
          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
            lang === code
              ? "bg-[#0D9488] text-white"
              : placement === "top"
                ? "text-slate-300 hover:bg-white/10"
                : "text-ink-muted hover:bg-surface"
          }`}
        >
          {code === "kiny" ? "KIN" : "ENG"}
        </button>
      ))}
    </div>
  );
}

export default function AdminPortalPage() {
  const [adminLang, setAdminLang] = useState<AdminLang>("kiny");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [partnerBusyId, setPartnerBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [currentPassphrase, setCurrentPassphrase] = useState("");
  const [newPassphrase, setNewPassphrase] = useState("");
  const [rotating, setRotating] = useState(false);
  const [adminCurrentPassword, setAdminCurrentPassword] = useState("");
  const [adminNewPassword, setAdminNewPassword] = useState("");
  const [rotatingAdmin, setRotatingAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const stored = window.localStorage.getItem(STORAGE_LANG);
        if (stored === "kiny" || stored === "eng") setAdminLang(stored);
      } catch {
        // storage unavailable
      }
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
    let active = true;
    void Promise.resolve().then(() => (active ? load() : undefined));
    // Live Supabase data refreshes every 15 seconds while the admin portal is open.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 15_000);
    const onFocus = () => void load(true);
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  const c = COPY[adminLang];
  const rwf = (n: number) => formatRwf(n);

  const togglePartner = async (institutionId: string, verified: boolean) => {
    setPartnerBusyId(institutionId);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/admin/partners", {
        method: "POST",
        body: JSON.stringify({ institutionId, verified }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Partner update failed.");
    } finally {
      setPartnerBusyId(null);
    }
  };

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
      const INZ = "#0D9488";
      const GOLD = "#D97706";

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
        doc.setFontSize(9.5);
        doc.setTextColor(100, 116, 139);
        doc.text(label, 42, y);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(OBS);
        doc.text(value, 553, y, { align: "right", maxWidth: 330 });
      };

      let y = 124;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(INZ);
      doc.text("1. USERS & PORTFOLIO", 42, y);
      doc.setDrawColor(GOLD);
      doc.line(42, y + 8, 553, y + 8);
      y += 30;
      row("Total users", String(data.users.total), y); y += 19;
      row(`${COPY.eng.tenants} / ${COPY.eng.residentialLandlords} / ${COPY.eng.commercialOwners}`, `${data.users.tenants} / ${data.users.residential_landlords} / ${data.users.commercial_plaza_owners}`, y); y += 19;
      row("Bank partners", String(data.users.bank_partners), y); y += 19;
      row("Properties (residential / commercial)", `${data.properties.total} (${data.properties.residential} / ${data.properties.commercial})`, y); y += 19;
      row("Units / retail shops", `${data.properties.units} / ${data.properties.shops}`, y); y += 30;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(INZ);
      doc.text("2. RENT VOLUME & PLATFORM REVENUE", 42, y);
      doc.setDrawColor(GOLD);
      doc.line(42, y + 8, 553, y + 8);
      y += 30;
      row("Verified rent volume", formatRwf(data.rent.verified_rent_volume_rwf), y); y += 19;
      row(`Payment fees (${formatRwf(data.revenue.payment_fee_each_rwf)} each)`, formatRwf(data.revenue.payment_fees_rwf), y); y += 19;
      row(`Tenant checks (${formatRwf(data.revenue.tenant_check_fee_each_rwf)} each)`, formatRwf(data.revenue.tenant_checks_rwf), y); y += 19;
      row(`Bank checks (${formatRwf(data.revenue.bank_check_fee_each_rwf)} each)`, formatRwf(data.revenue.bank_checks_rwf), y); y += 19;
      row("TOTAL PLATFORM REVENUE", formatRwf(data.revenue.total_rwf), y); y += 30;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(INZ);
      doc.text("3. DISTRICT COVERAGE", 42, y);
      doc.setDrawColor(GOLD);
      doc.line(42, y + 8, 553, y + 8);
      y += 28;
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text("DISTRICT", 42, y);
      doc.text("RESIDENTIAL", 170, y);
      doc.text("PLAZAS", 270, y);
      doc.text("UNITS", 350, y);
      doc.text("SHOPS", 430, y);
      y += 16;
      doc.setTextColor(OBS);
      for (const d of data.properties.byDistrict) {
        if (y > 660) { doc.addPage(); y = 60; }
        doc.setFont("helvetica", "bold");
        doc.text(d.district, 42, y);
        doc.setFont("helvetica", "normal");
        doc.text(String(d.residential_properties), 170, y);
        doc.text(String(d.commercial_plazas), 270, y);
        doc.text(String(d.units), 350, y);
        doc.text(String(d.shops), 430, y);
        y += 18;
      }
      y += 12;
      if (y > 650) { doc.addPage(); y = 60; }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(INZ);
      doc.text("4. TRUST & PARTNERS", 42, y);
      doc.setDrawColor(GOLD);
      doc.line(42, y + 8, 553, y + 8);
      y += 28;
      doc.setFontSize(9.5);
      row("Average citywide trust score", `${data.trust.average_score}/100`, y); y += 19;
      row("Gold / Silver / Bronze / High Risk", `${data.trust.gold} / ${data.trust.silver} / ${data.trust.bronze} / ${data.trust.high_risk}`, y); y += 19;
      row("Bank Loan Integrity Certificates", String(data.trust.bank_integrity_certificates), y); y += 19;
      row("Verified / total financial partners", `${data.partners.filter((p) => p.verified).length} / ${data.partners.length}`, y); y += 20;

      doc.addImage(qrData, "PNG", 42, 730, 62, 62);
      doc.setFontSize(8);
      doc.setFont("courier", "normal");
      doc.setTextColor(100, 116, 139);
      doc.text(COPY.eng.pdfQr, 116, 752);
      doc.text(verifyUrl, 116, 765, { maxWidth: 430 });
      doc.text(`${COPY.eng.pdfIssued} ${data.generatedAt}  |  ${COPY.eng.pdfLive}`, 116, 778);
      doc.save(`INZUTRUST-Board-Summary-${res.code}.pdf`);
      setNotice(c.boardExportHint);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not export board summary PDF.");
    } finally {
      setExporting(false);
    }
  };

  const rotatePassphrase = async (event: React.FormEvent) => {
    event.preventDefault();
    setRotating(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/auth/boss-login", {
        method: "PATCH",
        body: JSON.stringify({ current_passphrase: currentPassphrase, new_passphrase: newPassphrase }),
      });
      setCurrentPassphrase("");
      setNewPassphrase("");
      setNotice(c.rotateSuccess);
    } catch (e) {
      setError(localizeServerError(e instanceof Error ? e.message : "Could not update passphrase.", adminLang));
    } finally {
      setRotating(false);
    }
  };

  const rotateAdminPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setRotatingAdmin(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/auth/admin-login", {
        method: "PATCH",
        body: JSON.stringify({ current_password: adminCurrentPassword, new_password: adminNewPassword }),
      });
      setAdminCurrentPassword("");
      setAdminNewPassword("");
      setNotice(c.adminPasswordSaved);
    } catch (e) {
      setError(localizeServerError(e instanceof Error ? e.message : "Could not update admin password.", adminLang));
    } finally {
      setRotatingAdmin(false);
    }
  };

  if (loading && !overview) {
    return <LoadingState label={c.loading} />;
  }

  const trustTotal = overview
    ? Math.max(1, overview.trust.gold + overview.trust.silver + overview.trust.bronze + overview.trust.high_risk)
    : 1;

  return (
    <div className="flex flex-1 flex-col gap-5" style={{ backgroundColor: "#F8FAFC" }}>
      {/* Obsidian Slate executive hero with Emerald Teal & Champagne Gold accents */}
      <section
        className="rounded-2xl p-6 text-[#F8FAFC] shadow-lg sm:p-8"
        style={{ background: "linear-gradient(135deg, #0F172A 0%, #16233B 62%, #0F172A 100%)", borderTop: "3px solid #D97706" }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.2em] text-[#FCD34D]">{c.eyebrow}</p>
            <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{c.title}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">{c.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LanguageSwitcher lang={adminLang} onChange={setLang} label={c.switchLabel} placement="top" />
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
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4 text-[0.68rem] font-mono uppercase tracking-wider text-slate-400">
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0D9488]">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0D9488] opacity-75" />
          </span>
          {c.liveNow} · {c.liveData} · {c.autoRefresh}
          {overview && <span className="text-[#FCD34D]">· {c.generatedAt}: {overview.generatedAt.replace("T", " ").slice(0, 19)} UTC</span>}
        </div>
      </section>

      {error && <ErrorBanner message={error} title={c.errorTitle} onRetry={() => void load()} />}
      {notice && <p className="rounded-xl border border-[#0D9488]/40 bg-[#CCFBF1]/60 px-4 py-2 text-xs font-semibold text-[#0F766E]">{notice}</p>}

      {overview && (
        <>
          {/* Second English/Kinyarwanda switcher placed directly above KPIs */}
          <div className="executive-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
              <span className="text-xs font-bold text-ink">{c.switchHint}</span>
            </div>
            <LanguageSwitcher lang={adminLang} onChange={setLang} label={c.switchLabel} placement="metrics" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label={c.tenants} value={String(overview.users.tenants)} hint={`${c.userSplit} · ${overview.users.total}`} />
            <Kpi label={c.residentialLandlords} value={String(overview.users.residential_landlords)} hint={c.userSplit} accent="gold" />
            <Kpi label={c.commercialOwners} value={String(overview.users.commercial_plaza_owners)} hint={c.userSplit} />
            <Kpi label={c.bankPartners} value={String(overview.users.bank_partners)} hint={c.userSplit} accent="gold" />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="executive-card p-5">
              <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-muted">{c.portfolio}</p>
              <p className="mt-2 font-display text-3xl font-extrabold text-[#0D9488]">{overview.properties.total}</p>
              <div className="mt-4 space-y-2 text-xs">
                <Detail label={c.residential} value={String(overview.properties.residential)} />
                <Detail label={c.commercial} value={String(overview.properties.commercial)} />
                <Detail label={c.units} value={String(overview.properties.units)} />
                <Detail label={c.shops} value={String(overview.properties.shops)} />
              </div>
            </div>
            <div className="executive-card p-5">
              <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-muted">{c.rentVolume}</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#0D9488] sm:text-3xl">{rwf(overview.rent.verified_rent_volume_rwf)}</p>
              <p className="mt-3 text-xs text-ink-muted">{c.verifiedPayments}: {overview.rent.verified_payments}</p>
              <p className="mt-2 border-t border-line pt-3 text-[0.68rem] font-semibold uppercase tracking-wider text-champagne">{c.platformRevenue}</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-[#D97706]">{rwf(overview.revenue.total_rwf)}</p>
            </div>
            <div className="executive-card p-5">
              <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-muted">{c.revenueBreakdown}</p>
              <div className="mt-4 space-y-3 text-xs">
                <Detail label={`${c.paymentFees} (${rwf(overview.revenue.payment_fee_each_rwf)} ${c.each})`} value={rwf(overview.revenue.payment_fees_rwf)} />
                <Detail label={`${c.tenantChecks} (${rwf(overview.revenue.tenant_check_fee_each_rwf)} ${c.each})`} value={rwf(overview.revenue.tenant_checks_rwf)} />
                <Detail label={`${c.bankChecks} (${rwf(overview.revenue.bank_check_fee_each_rwf)} ${c.each})`} value={rwf(overview.revenue.bank_checks_rwf)} />
              </div>
              <div className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-[0.68rem] text-ink-muted">
                <Database className="h-3.5 w-3.5 text-[#0D9488]" />
                Supabase · {c.generatedAt}: {overview.generatedAt.slice(11, 19)} UTC
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="executive-card p-5">
              <h2 className="font-display text-base font-bold text-ink">{c.districtTitle}</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                      <th className="pb-2">{c.district}</th>
                      <th className="pb-2 text-right">{c.districtResidential}</th>
                      <th className="pb-2 text-right">{c.districtCommercial}</th>
                      <th className="pb-2 text-right">{c.districtUnits}</th>
                      <th className="pb-2 text-right">{c.districtShops}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.properties.byDistrict.map((d) => (
                      <tr key={d.district} className="border-b border-line/60 last:border-0">
                        <td className="py-2.5 font-semibold text-ink">{d.district}</td>
                        <td className="py-2.5 text-right text-ink">{d.residential_properties}</td>
                        <td className="py-2.5 text-right text-ink">{d.commercial_plazas}</td>
                        <td className="py-2.5 text-right text-ink">{d.units}</td>
                        <td className="py-2.5 text-right font-bold text-[#0D9488]">{d.shops}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="executive-card p-5">
              <h2 className="font-display text-base font-bold text-ink">{c.trustTitle}</h2>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div>
                  <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-muted">{c.averageScore}</p>
                  <p className="mt-1 font-display text-3xl font-extrabold text-[#D97706]">{overview.trust.average_score}/100</p>
                </div>
                <div className="text-right text-xs text-ink-muted">
                  {c.scoredUsers}: <strong className="text-ink">{overview.trust.scored_users}</strong>
                  <p className="mt-1">{c.bankCertificates}: <strong className="text-[#0D9488]">{overview.trust.bank_integrity_certificates}</strong></p>
                </div>
              </div>
              <p className="mt-5 text-[0.68rem] font-semibold uppercase tracking-wider text-ink-muted">{c.tierDistribution}</p>
              <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-surface-muted">
                <span style={{ width: `${(overview.trust.gold / trustTotal) * 100}%`, background: "#D97706" }} />
                <span style={{ width: `${(overview.trust.silver / trustTotal) * 100}%`, background: "#94A3B8" }} />
                <span style={{ width: `${(overview.trust.bronze / trustTotal) * 100}%`, background: "#0D9488" }} />
                <span style={{ width: `${(overview.trust.high_risk / trustTotal) * 100}%`, background: "#DC2626" }} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <TierItem label={c.gold} count={overview.trust.gold} color="#D97706" />
                <TierItem label={c.silver} count={overview.trust.silver} color="#94A3B8" />
                <TierItem label={c.bronze} count={overview.trust.bronze} color="#0D9488" />
                <TierItem label={c.highRisk} count={overview.trust.high_risk} color="#DC2626" />
              </div>
            </section>
          </div>

          <section className="executive-card p-5">
            <h2 className="font-display text-base font-bold text-ink">{c.partnersTitle}</h2>
            {!overview.partners.length ? (
              <p className="mt-4 rounded-xl border border-dashed border-line bg-surface-muted/50 p-4 text-xs text-ink-muted">{c.noPartners}</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                      <th className="pb-2">{c.partner}</th>
                      <th className="pb-2">{c.partnerType}</th>
                      <th className="pb-2">{c.partnerBranch}</th>
                      <th className="pb-2">{c.partnerStatus}</th>
                      <th className="pb-2 text-right">{c.partnerAction}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.partners.map((p) => (
                      <tr key={p.id} className="border-b border-line/60 last:border-0">
                        <td className="py-3 font-semibold text-ink">{p.institution_name}</td>
                        <td className="py-3 text-ink-muted">{p.institution_type ?? "-"}</td>
                        <td className="py-3 text-ink-muted">{p.branch_name ?? "-"}</td>
                        <td className="py-3">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[0.65rem] font-bold ${p.verified ? "bg-[#CCFBF1] text-[#0F766E]" : "bg-gold-soft text-champagne"}`}>
                            {p.verified ? c.verified : c.unverified}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            disabled={partnerBusyId === p.id}
                            onClick={() => void togglePartner(p.id, !p.verified)}
                            className={`rounded-lg px-3 py-1.5 text-[0.7rem] font-bold text-white disabled:opacity-50 ${p.verified ? "bg-obsidian" : "bg-[#0D9488]"}`}
                          >
                            {p.verified ? c.revokePartner : c.verifyPartner}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="executive-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <h2 className="font-display text-base font-bold text-ink">{c.privateAccessTitle}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{c.privateAccessBody}</p>
              </div>
              <form onSubmit={(e) => void rotatePassphrase(e)} className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-end">
                <div>
                  <label htmlFor="boss-current-pass" className="mb-1 block text-[0.65rem] font-semibold uppercase tracking-wider text-ink-muted">
                    {c.currentPassphrase}
                  </label>
                  <input
                    id="boss-current-pass"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={currentPassphrase}
                    onChange={(e) => setCurrentPassphrase(e.target.value)}
                    className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-[#0D9488] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="boss-new-pass" className="mb-1 block text-[0.65rem] font-semibold uppercase tracking-wider text-ink-muted">
                    {c.newPassphrase}
                  </label>
                  <input
                    id="boss-new-pass"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    required
                    value={newPassphrase}
                    onChange={(e) => setNewPassphrase(e.target.value)}
                    className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-[#0D9488] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={rotating}
                  className="rounded-lg bg-[#0D9488] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0B7F75] disabled:opacity-50"
                >
                  {rotating ? c.rotating : c.rotate}
                </button>
              </form>
            </div>
          </section>

          <section className="executive-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  <KeyRound className="h-4 w-4 text-[#D97706]" />
                  {c.adminPasswordTitle}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{c.adminPasswordBody}</p>
              </div>
              <form onSubmit={(e) => void rotateAdminPassword(e)} className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-end">
                <div>
                  <label htmlFor="admin-current-password" className="mb-1 block text-[0.65rem] font-semibold uppercase tracking-wider text-ink-muted">
                    {c.adminCurrentPassword}
                  </label>
                  <input
                    id="admin-current-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={adminCurrentPassword}
                    onChange={(e) => setAdminCurrentPassword(e.target.value)}
                    className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-[#0D9488] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="admin-new-password" className="mb-1 block text-[0.65rem] font-semibold uppercase tracking-wider text-ink-muted">
                    {c.adminNewPassword}
                  </label>
                  <input
                    id="admin-new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={adminNewPassword}
                    onChange={(e) => setAdminNewPassword(e.target.value)}
                    className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-[#0D9488] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={rotatingAdmin}
                  className="rounded-lg bg-[#D97706] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#B45309] disabled:opacity-50"
                >
                  {rotatingAdmin ? c.rotating : c.rotate}
                </button>
              </form>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, hint, accent = "emerald" }: { label: string; value: string; hint?: string; accent?: "emerald" | "gold" }) {
  return (
    <div className="executive-card p-4 sm:p-5">
      <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-muted">{label}</p>
      <p className={`mt-2 font-display text-2xl font-extrabold ${accent === "gold" ? "text-[#D97706]" : "text-[#0D9488]"}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-ink-muted">{label}</span>
      <span className="shrink-0 font-bold text-ink">{value}</span>
    </div>
  );
}

function TierItem({ label, count, color }: { label: string; count: number; color: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-muted/40 px-3 py-2">
      <span className="inline-flex items-center gap-2 text-ink-muted">
        <span className="h-2 w-2 rounded-full" style={{ background: color }} />
        {label}
      </span>
      <span className="font-bold text-ink">{count}</span>
    </div>
  );
}
