"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, Download, X } from "lucide-react";
import { ConsentKeyIcon, PassportIcon, QrVerifyIcon, VerifiedSealIcon } from "@/components/Icons";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { ShareLinks } from "@/components/ShareLinks";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { tierTranslationKey } from "@/lib/i18n";
import { apiFetch } from "@/lib/auth";
import { downloadPassportPdf } from "@/lib/production-pdf";
import { formatRwf, isPaymentVerified, type LeaseRow, type PaymentRow } from "@/lib/data";
import type { TranslationKey } from "@/lib/i18n";

type MonthState = "onTime" | "late" | "partial" | "upcoming" | "noData";

function heatState(payment: PaymentRow | undefined, lease: LeaseRow | undefined, isCurrentMonth: boolean): MonthState {
  if (!payment) return isCurrentMonth ? "upcoming" : "noData";
  const ext = payment as PaymentRow & { lifecycle_status?: string };
  const verified = ext.lifecycle_status ? ext.lifecycle_status === "verified" : isPaymentVerified(payment);
  if (!verified) return "partial"; // Submitted / pending confirmation — not yet settled
  const grace = lease?.grace_period_days ?? 0;
  if ((payment.days_late ?? 0) > grace) return "late";
  return "onTime";
}

function monthLabel(month: string, language: string) {
  const [year, index] = month.split("-").map(Number);
  const locale = { kiny: "rw", eng: "en-GB", fre: "fr-FR", kisw: "sw-TZ" }[language] ?? "en-GB";
  return new Date(year, (index ?? 1) - 1, 1).toLocaleDateString(locale, { month: "short" });
}

export default function TenantPassportPage() {
  const { t, language, activeUser, activeScore, refresh } = useAppContext();
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinCopied, setPinCopied] = useState(false);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.all([
      apiFetch<{ payments: PaymentRow[] }>("/api/payments"),
      apiFetch<{ leases: LeaseRow[] }>("/api/leases"),
    ])
      .then(([payResult, leaseResult]) => {
        if (!active) return;
        setPayments(payResult.payments);
        setLeases(leaseResult.leases);
        setLoadError(null);
        refresh();
      })
      .catch((e) => {
        if (active) setLoadError(e instanceof Error ? e.message : t("ui.err.loadPayments"));
      });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUser?.id]);

  const score = Math.round(Number(activeScore?.total_score ?? 70));
  const normalized = Math.max(0, Math.min(100, score));
  const circumference = 2 * Math.PI * 54;
  const dashOffset = circumference * (1 - normalized / 100);
  const activeLease = leases.find((l) => l.status === "active") ?? leases[0] ?? null;
  const passportCode = activeScore?.passport_code ?? t("ui.common.pending");
  const verifiedPayments = payments.filter((p) => isPaymentVerified(p));

  const months = useMemo(() => {
    const now = new Date();
    const out: { month: string; label: string; state: MonthState }[] = [];
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const payment = payments.find((p) => p.billing_month === key);
      const lease = payment ? leases.find((l) => l.id === payment.lease_id) : activeLease ?? undefined;
      out.push({ month: key, label: monthLabel(key, language), state: heatState(payment, lease ?? undefined, i === 0) });
    }
    return out;
  }, [payments, language, leases, activeLease]);

  const stateLabelKey: Record<MonthState, TranslationKey> = {
    onTime: "tenant.onTime", late: "tenant.late", partial: "tenant.partial",
    upcoming: "tenant.upcoming", noData: "tenant.noData",
  };
  const cellColor: Record<MonthState, string> = {
    onTime: "bg-emerald-trust text-white border-emerald-trust",
    late: "bg-red-500 text-white border-red-500",
    partial: "bg-gold-soft text-champagne border-champagne/50",
    upcoming: "bg-surface-muted text-ink-muted border-dashed border-line",
    noData: "bg-surface-muted text-ink-muted border-line",
  };

  const copyCode = async () => {
    try { await navigator.clipboard.writeText(passportCode); setPinCopied(true); }
    catch { setPinCopied(false); }
  };

  const issuePassportPdf = async () => {
    if (!activeUser || !activeScore) return;
    const onTime = verifiedPayments.filter((p) => (p.days_late ?? 0) <= (activeLease?.grace_period_days ?? 3)).length;
    await downloadPassportPdf(
      activeScore,
      activeUser,
      { verifiedMonths: verifiedPayments.length, onTimeMonths: onTime },
      window.location.origin,
    );
  };

  const bannerError = loadError;
  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        eyebrow={t("tenant.eyebrow")}
        title={t("tenant.title")}
        subtitle={t("tenant.subtitle")}
        actions={
          <>
            <button
              type="button"
              onClick={() => setPinOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink hover:border-emerald-trust/60"
            >
              <ConsentKeyIcon size={16} />
              {t("share.consentTitle")}
            </button>
            <Link href="/tenant/pay" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B7F75]">
              <ArrowUpRight className="h-3.5 w-3.5" />
              {t("nav.payRent")}
            </Link>
          </>
        }
      />
      {bannerError && <ErrorBanner message={bannerError} />}
      <GraceCountdownBanner lease={activeLease} />

      <div className="grid gap-5 lg:grid-cols-5">
        <section className="executive-card flex flex-col items-center p-6 text-center lg:col-span-2">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
            <PassportIcon size={26} />
          </span>
          <h2 className="mt-3 font-display text-lg font-bold text-ink">{activeUser?.full_name}</h2>
          <p className="mt-0.5 text-xs text-ink-muted">{t(tierTranslationKey(activeScore?.tier))}</p>
          <div className="relative mt-5 h-36 w-36">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
              <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeWidth="9" className="text-surface-muted" />
              <circle cx="60" cy="60" r="54" fill="none" stroke="#0D9488" strokeWidth="9" strokeLinecap="round"
                strokeDasharray={circumference} strokeDashoffset={dashOffset} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-3xl font-extrabold text-ink">{score}</span>
              <span className="font-mono text-[0.62rem] uppercase tracking-wider text-ink-muted">/ 100</span>
            </div>
          </div>
          <p className="mt-3 font-mono text-[0.68rem] text-emerald-trust">{t("share.pinLabel")}: {passportCode}</p>
          <button
            type="button"
            onClick={() => void issuePassportPdf()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink"
          >
            <Download className="h-3.5 w-3.5" />
            {t("ui.tenant.passportPdf")}
          </button>
        </section>

        <div className="space-y-5 lg:col-span-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCard label={t("ui.tenant.verifiedReceipts")} value={String(verifiedPayments.length)} hint={t("ui.tenant.confirmedOnly")} />
            <StatCard label={t("ui.tenant.onTimeVerifiedMonths")} value={String(verifiedPayments.filter((p) => (p.days_late ?? 0) <= (leases.find((l) => l.id === p.lease_id)?.grace_period_days ?? 3)).length)} accent="gold" />
          </div>
          <section className="executive-card p-5">
            <div className="flex items-center gap-2">
              <VerifiedSealIcon size={17} className="text-emerald-trust" />
              <h2 className="font-display text-sm font-bold text-ink">{t("ui.tenant.heatmap")}</h2>
            </div>
            <div className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-12">
              {months.map((m) => (
                <div key={m.month} title={`${m.label}: ${t(stateLabelKey[m.state])}`} className="text-center">
                  <div className={`h-9 rounded-lg border ${cellColor[m.state]}`} />
                  <p className="mt-1 text-[0.6rem] text-ink-muted">{m.label}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-[0.65rem] text-ink-muted">
              <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded bg-emerald-trust" /> {t("ui.tenant.legendOnTime")}</span>
              <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded bg-amber-400" /> {t("ui.tenant.legendPending")}</span>
              <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded bg-red-500" /> {t("ui.tenant.legendLate")}</span>
            </div>
          </section>
        </div>
      </div>

      <section className="executive-card mt-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-ink">{t("ui.tenant.recentActivity")}</h2>
            <p className="mt-1 text-xs text-ink-muted">{t("ui.tenant.pendingSeparate")}</p>
          </div>
          <Link href="/tenant/receipts" className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-trust">
            <QrVerifyIcon size={15} />
            {t("nav.receipts")} →
          </Link>
        </div>
        {payments.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                  <th className="py-2 pr-3">{t("ui.tenant.thReceipt")}</th>
                  <th className="py-2 pr-3">{t("ledger.date")}</th>
                  <th className="py-2 pr-3">{t("ui.tenant.thStatus")}</th>
                  <th className="py-2 text-right">{t("ledger.amount")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {payments.slice(0, 6).map((p) => {
                  const ext = p as PaymentRow & { lifecycle_status?: string };
                  const st = ext.lifecycle_status ?? (isPaymentVerified(p) ? "verified" : "pending");
                  const lease = leases.find((l) => l.id === p.lease_id);
                  const amount = Number(p.rent_amount_paid_rwf ?? ((lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0)));
                  return (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-ink">{p.receipt_code}</td>
                      <td className="py-2.5 pr-3 text-ink-muted">{(p.paid_at ?? p.created_at).slice(0, 10)}</td>
                      <td className={`py-2.5 pr-3 font-semibold uppercase ${st === "verified" ? "text-emerald-trust" : st === "rejected" ? "text-red-500" : "text-champagne"}`}>
                        {st === "verified" ? t("ui.owner.statusVerified") : st === "rejected" ? t("ui.owner.statusRejected") : t("ui.owner.statusPending")}
                      </td>
                      <td className="py-2.5 text-right font-mono text-ink">{formatRwf(amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-4">
            <EmptyState title={t("empty.payments")} body={t("empty.paymentsBody")} action={
              <Link href="/tenant/pay" className="inline-flex rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
                {t("countdown.payNow")}
              </Link>
            } />
          </div>
        )}
      </section>

      {pinOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/70 p-4" role="dialog" aria-modal="true">
          <div className="executive-card w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[0.64rem] uppercase tracking-[0.2em] text-emerald-trust">LAW N° 058/2021</p>
                <h2 className="mt-1 font-display text-lg font-bold text-ink">{t("share.consentTitle")}</h2>
              </div>
              <button type="button" onClick={() => setPinOpen(false)} aria-label={t("common.close")}>
                <X className="h-4 w-4 text-ink-muted" />
              </button>
            </div>
            <p className="mt-3 text-xs text-ink-muted">{t("ui.tenant.pinShareNote")}</p>
            <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-surface-muted/60 px-4 py-3">
              <span className="font-mono text-xl font-bold tracking-[0.35em] text-emerald-trust">{passportCode}</span>
              <button type="button" onClick={() => void copyCode()} className="inline-flex items-center gap-1 text-xs font-semibold text-ink">
                {pinCopied ? <Check className="h-3.5 w-3.5 text-emerald-trust" /> : <Copy className="h-3.5 w-3.5" />}
                {pinCopied ? t("common.copied") : t("common.copy")}
              </button>
            </div>
            <div className="mt-5">
              <ShareLinks kind="consent" code={passportCode} url={typeof window !== "undefined" ? `${window.location.origin}/verify/${passportCode}` : undefined} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
