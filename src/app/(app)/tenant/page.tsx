"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, Download, X } from "lucide-react";
import {
  CertificateIcon,
  ConsentKeyIcon,
  HeatmapIcon,
  PassportIcon,
  QrVerifyIcon,
  ReadinessIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { useAppContext } from "@/context/AppContext";
import { downloadCertificatePdf } from "@/lib/receiptPdf";
import { formatRwf, getPayments, getScoreOverride, type PaymentRecord } from "@/lib/store";
import type { TranslationKey } from "@/lib/i18n";

const PASSPORT_ID = "INZ-8492-KGL";
const CONSENT_PIN = "849210";

type MonthState = "onTime" | "late" | "partial" | "upcoming" | "noData";

function heatState(payment: PaymentRecord | undefined): MonthState {
  if (!payment) return "noData";
  if (payment.payment_type === "partial") return "partial";
  const day = new Date(payment.created_at).getUTCDate();
  return day > 5 ? "late" : "onTime";
}

function monthLabel(month: string, language: string) {
  const [year, index] = month.split("-").map(Number);
  const locale = { kiny: "rw", eng: "en-GB", fre: "fr-FR", kisw: "sw-TZ" }[language] ?? "en-GB";
  const date = new Date(year, (index ?? 1) - 1, 1);
  return date.toLocaleDateString(locale, { month: "short" });
}

export default function TenantPassportPage() {
  const { t, tenantUser, language } = useAppContext();
  const [pinOpen, setPinOpen] = useState(false);
  const [pinCopied, setPinCopied] = useState(false);
  const [consentRevoked, setConsentRevoked] = useState(false);
  const [certificateIssued, setCertificateIssued] = useState(false);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [ringReady, setRingReady] = useState(false);

  useEffect(() => {
    let active = true;
    let frame = 0;
    void Promise.resolve().then(() => {
      if (!active) return;
      setPayments(getPayments());
      frame = requestAnimationFrame(() => {
        if (active) setRingReady(true);
      });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, []);

  const score = getScoreOverride(tenantUser.id) ?? tenantUser.score;
  const normalized = Math.max(0, Math.min(100, Math.round((score / 1000) * 1000) / 10));
  const circumference = 2 * Math.PI * 54;
  const dashOffset = ringReady ? circumference * (1 - normalized / 100) : circumference;
  const latestReceipt = payments[0];
  const onTimeMonths = Math.max(
    tenantUser.streak_months,
    payments.filter((p) => p.payment_type === "full").length,
  );

  const months = useMemo(() => {
    const now = new Date();
    const out: { month: string; label: string; state: MonthState; payment?: PaymentRecord }[] = [];
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const payment = payments.find((p) => p.month === key);
      const state = i === 0 && !payment ? "upcoming" : heatState(payment);
      out.push({ month: key, label: monthLabel(key, language), state, payment });
    }
    return out;
  }, [payments, language]);

  const stateLabelKey: Record<MonthState, TranslationKey> = {
    onTime: "tenant.onTime",
    late: "tenant.late",
    partial: "tenant.partial",
    upcoming: "tenant.upcoming",
    noData: "tenant.noData",
  };

  const cellColor: Record<MonthState, string> = {
    onTime: "bg-emerald-trust text-white border-emerald-trust",
    late: "bg-champagne text-white border-champagne",
    partial: "bg-gold-soft text-champagne border-champagne/50",
    upcoming: "bg-surface-muted text-ink-muted border-dashed border-line",
    noData: "bg-surface-muted text-ink-muted border-line",
  };

  const copyPin = async () => {
    try {
      await navigator.clipboard.writeText(CONSENT_PIN);
      setPinCopied(true);
    } catch {
      setPinCopied(false);
    }
  };

  const issueCertificate = async () => {
    setCertificateIssued(true);
    try {
      await downloadCertificatePdf({
        holder: tenantUser.full_name,
        nationalId: tenantUser.national_id,
        tin: tenantUser.tin,
        score,
        onTimeMonths: onTimeMonths + 1,
        issuedAt: new Date().toISOString(),
        reference: `INZ-CERT-${tenantUser.tin}`,
      });
    } catch {
      // Certificate status still reflects the issued integrity record.
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.2em] text-emerald-trust">
            {t("tenant.eyebrow")}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <PassportIcon size={24} />
            </span>
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl">
              {t("tenant.title")}
            </h1>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t("tenant.subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/tenant/score"
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink hover:border-emerald-trust/60"
          >
            <VerifiedSealIcon size={16} />
            {t("tenant.viewScore")}
          </Link>
          <Link
            href="/tenant/pay"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B7F75]"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            {t("tenant.payNow")}
          </Link>
        </div>
      </div>

      {/* 3D Metallic Rental Passport */}
      <section className="passport-card p-6 sm:p-8">
        <div className="passport-sheen decorative absolute -inset-x-10 -top-24 h-80" />
        <div className="passport-emboss decorative absolute -right-8 -bottom-10 pointer-events-none">
          <InzuTrustLogo tone="light" size="lg" />
        </div>

        <div className="relative z-10 flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-4">
              <InzuTrustLogo tone="light" size="sm" />
              <span className="rounded-full border border-[#D97706]/70 bg-[#D97706]/15 px-3 py-1 font-mono text-[0.65rem] font-bold uppercase tracking-[0.18em] text-[#FCD34D]">
                {t("passport.tierGold")}
              </span>
            </div>

            <div className="mt-7 flex items-center gap-3">
              <div className="passport-chip h-8 w-11 rounded-md border border-[#FDE68A]/60" />
              <QrVerifyIcon size={20} className="text-[#D97706]" />
              <span className="font-mono text-xs tracking-[0.2em] text-slate-400">
                {PASSPORT_ID}
              </span>
            </div>

            <p className="mt-6 font-mono text-[0.65rem] uppercase tracking-[0.22em] text-[#D97706]">
              {t("passport.title")}
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-extrabold tracking-[-0.02em] text-white sm:text-3xl">
              {tenantUser.full_name}
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              {t(tenantUser.labelKey)} · {tenantUser.district}, Kigali
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-trust/50 bg-emerald-trust/15 px-3 py-1.5 text-xs font-semibold text-emerald-200">
                <VerifiedSealIcon size={15} />
                {t("passport.verifiedId")}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D97706]/50 bg-[#D97706]/15 px-3 py-1.5 text-xs font-semibold text-amber-200">
                <ConsentKeyIcon size={15} />
                {t("passport.verifiedTin")} · {tenantUser.tin}
              </span>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-white/10 pt-4 font-mono text-[0.68rem] text-slate-400">
              <span>{t("passport.memberSince")}: 2024</span>
              <span>N° {tenantUser.national_id}</span>
              <span>{t("passport.issuedBy")}</span>
            </div>
          </div>

          {/* Animated circular Trust Score ring (0–100) */}
          <div className="flex shrink-0 flex-col items-center rounded-2xl border border-white/10 bg-white/[0.04] px-6 py-5">
            <div className="relative h-36 w-36">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
                <circle cx="60" cy="60" r="54" fill="none" strokeWidth="8" className="trust-ring-track" />
                <circle
                  cx="60"
                  cy="60"
                  r="54"
                  fill="none"
                  stroke="#0D9488"
                  strokeWidth="8"
                  className="trust-ring-progress trust-ring-animate"
                  style={{ strokeDashoffset: dashOffset }}
                />
                <circle cx="60" cy="60" r="46" fill="none" stroke="#D97706" strokeWidth="0.8" strokeDasharray="3 4" opacity="0.6" />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-3xl font-extrabold tabular-nums text-white">
                  {normalized.toFixed(1)}
                </span>
                <span className="font-mono text-[0.62rem] uppercase tracking-[0.18em] text-[#D97706]">
                  / 100
                </span>
              </div>
            </div>
            <p className="mt-3 font-mono text-xs font-bold text-emerald-300">
              {score} / 1000 · {tenantUser.tier}
            </p>
            <p className="mt-0.5 text-[0.7rem] text-slate-400">{t("passport.scoreLabel")}</p>
            <button
              type="button"
              onClick={() => {
                setPinCopied(false);
                setPinOpen(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#D97706]/60 bg-[#D97706]/20 px-3 py-2 text-xs font-semibold text-amber-100 transition-colors hover:bg-[#D97706]/35"
            >
              <ConsentKeyIcon size={15} />
              {t("passport.sharePin")}
            </button>
          </div>
        </div>
      </section>

      {/* Rent-to-Loan Readiness + Latest receipt */}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="executive-card p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[0.66rem] uppercase tracking-[0.18em] text-emerald-trust">
                {t("tenant.readiness")}
              </p>
              <h2 className="card-heading mt-1 text-ink">{onTimeMonths + 1} {t("dash.months")}</h2>
              <p className="mt-2 text-sm text-ink-muted">{t("tenant.readinessDesc")}</p>
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-emerald-trust">
              <ReadinessIcon size={24} />
            </span>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={issueCertificate}
              className="inline-flex items-center gap-2 rounded-xl bg-obsidian px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
            >
              <CertificateIcon size={17} />
              {t("tenant.bankCertificate")}
            </button>
            {certificateIssued && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-semibold text-emerald-trust">
                <VerifiedSealIcon size={15} />
                {t("tenant.certificateReady")}
              </span>
            )}
          </div>
          {certificateIssued && (
            <div className="mt-4 rounded-xl border border-line bg-surface-muted/70 p-3 text-xs text-ink-muted">
              <p className="font-semibold text-ink">{t("tenant.certificateTitle")}</p>
              <p className="mt-1">{t("tenant.certificateDesc")}</p>
              <button
                type="button"
                onClick={issueCertificate}
                className="mt-2 inline-flex items-center gap-1.5 font-semibold text-emerald-trust hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                {t("tenant.downloadCertificate")}
              </button>
            </div>
          )}
        </section>

        <section className="executive-card p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[0.66rem] uppercase tracking-[0.18em] text-champagne">
                {t("tenant.latestReceipt")}
              </p>
              <h2 className="card-heading mt-1 font-mono text-ink">
                {latestReceipt?.code ?? "INZ-2026-104982"}
              </h2>
              <p className="mt-2 text-sm text-ink-muted">
                {latestReceipt
                  ? `${monthLabel(latestReceipt.month, language)} ${latestReceipt.month.slice(0, 4)} · ${latestReceipt.owner_name}`
                  : t("receipts.noReceipts")}
              </p>
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gold-soft text-champagne">
              <QrVerifyIcon size={24} />
            </span>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <div>
              <p className="text-xs text-ink-muted">{t("receipts.amount")}</p>
              <p className="kpi-number mt-1 text-xl text-emerald-trust">
                {formatRwf(latestReceipt?.amount_rwf ?? 467000)}
              </p>
            </div>
            <Link
              href={latestReceipt ? `/tenant/receipts?code=${latestReceipt.code}` : "/tenant/receipts"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-trust bg-accent-soft/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-trust hover:bg-accent-soft"
            >
              {t("tenant.viewReceipts")}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>

      {/* 12-month horizontal Payment Heatmap */}
      <section className="executive-card mt-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <HeatmapIcon size={21} />
              <h2 className="card-heading text-ink">{t("tenant.heatmap")}</h2>
            </div>
            <p className="mt-1.5 text-sm text-ink-muted">{t("tenant.heatmapDesc")}</p>
          </div>
          <div className="flex flex-wrap gap-2 text-[0.68rem] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-sm bg-emerald-trust" />
              {t("tenant.onTime")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-sm bg-champagne" />
              {t("tenant.late")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-sm border border-champagne/50 bg-gold-soft" />
              {t("tenant.partial")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-sm border border-dashed border-line bg-surface-muted" />
              {t("tenant.upcoming")}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-6 gap-2 sm:grid-cols-12">
          {months.map((item) => (
            <div key={item.month} className="flex flex-col items-center gap-1.5">
              <div
                title={`${item.label} ${item.month.slice(0, 4)} · ${t(stateLabelKey[item.state])}`}
                className={`heatmap-cell flex h-14 w-full items-center justify-center rounded-xl border font-mono text-[0.7rem] font-bold sm:h-16 ${cellColor[item.state]}`}
              >
                {item.state === "onTime" ? (
                  <Check className="h-4 w-4" />
                ) : item.state === "upcoming" ? (
                  "…"
                ) : item.state === "noData" ? (
                  "—"
                ) : (
                  "!"
                )}
              </div>
              <span className="text-[0.65rem] font-semibold text-ink-muted">{item.label}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 border-t border-line pt-3 font-mono text-[0.68rem] text-ink-muted">
          {t("tenant.issuedReceipts")}: {payments.length} · {t("tenant.log")} · {PASSPORT_ID}
        </p>
      </section>

      {/* Share Consent PIN Modal */}
      {pinOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("passport.pinTitle")}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-onyx/75 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPinOpen(false);
          }}
        >
          <div className="executive-card w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
                  <ConsentKeyIcon size={22} />
                </span>
                <h2 className="font-display text-lg font-bold text-ink">{t("passport.pinTitle")}</h2>
              </div>
              <button
                type="button"
                onClick={() => setPinOpen(false)}
                aria-label={t("common.close")}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">{t("passport.pinDesc")}</p>

            <div className="mt-5 rounded-2xl border border-[#D97706]/40 bg-gold-soft/50 p-5 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-champagne">
                {t("passport.pinLabel")}
              </p>
              <p className="mt-2 font-mono text-4xl font-extrabold tracking-[0.35em] text-ink">
                {consentRevoked ? "••••••" : CONSENT_PIN}
              </p>
              <p className="mt-2 font-mono text-[0.68rem] text-ink-muted">
                {t("passport.pinExpiry")}
              </p>
            </div>

            <p className="mt-4 rounded-xl bg-surface-muted/70 p-3 text-xs leading-relaxed text-ink-muted">
              {t("passport.consentScope")}
            </p>

            {consentRevoked && (
              <p role="alert" className="mt-3 text-xs font-semibold text-champagne">
                {t("passport.revoked")}
              </p>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={consentRevoked}
                onClick={copyPin}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {pinCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {pinCopied ? t("passport.pinCopied") : t("common.copy")}
              </button>
              <button
                type="button"
                onClick={() => setConsentRevoked((v) => !v)}
                className="inline-flex items-center justify-center rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink hover:border-champagne"
              >
                {consentRevoked ? t("common.confirm") : t("passport.revokeConsent")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
