"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Download, Eye, EyeOff, QrCode, ShieldCheck } from "lucide-react";
import { FeeLedgerPanel } from "@/components/FeeLedgerPanel";
import { EmptyState, ErrorBanner, PageHeader } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { tierTranslationKey } from "@/lib/i18n";
import { apiFetch } from "@/lib/auth";
import { downloadScreeningReportPdf } from "@/lib/production-pdf";
import {
  TENANT_SCREENING_FEE_RWF,
  formatRwf,
  tierLabel,
  type PassportCheckRow,
  type TrustScoreRow,
  type UserRow,
} from "@/lib/data";

interface ScreeningResult {
  ref: string;
  check: PassportCheckRow;
  score: TrustScoreRow | null;
  stats: {
    verified_count: number;
    on_time_count: number;
    late_within_grace_count: number;
    late_count: number;
    consecutive_on_time_months: number;
    verified_rent_total_rwf: number;
    lease_count: number;
  };
  tenant: {
    id: string;
    full_name: string;
    phone: string;
    national_id_masked: string;
    national_id_last4: string;
    kyc_status: string | null;
  };
  revealableNationalId: string;
  consentRef: string;
  consentSource: string;
}

interface ScreeningHistoryItem {
  ref: string;
  check: PassportCheckRow;
  score: { total_score: number; tier: string; passport_code: string } | null;
  tenant: { id: string; full_name: string; phone: string; national_id_masked: string; kyc_status: string | null };
  stats: { verified_count: number; on_time_count: number; late_count: number };
}

function toUserRow(t: { id: string; full_name: string; phone: string; kyc_status: string | null }, fallbackDate: string): UserRow {
  return {
    id: t.id,
    full_name: t.full_name,
    phone: t.phone,
    national_id: "",
    email: null,
    tin_number: null,
    kyc_status: t.kyc_status,
    owner_invite_code: null,
    created_at: fallbackDate,
  };
}

export default function LeaseScreeningPage() {
  const { activeUser, role, t } = useAppContext();
  const [consentCode, setConsentCode] = useState("");
  const [applicantPhone, setApplicantPhone] = useState("");
  const [result, setResult] = useState<ScreeningResult | null>(null);
  const [revealNid, setRevealNid] = useState(false);
  const [history, setHistory] = useState<ScreeningHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: ScreeningHistoryItem[] }>("/api/screening/history");
      setHistory(res.items);
    } catch {
      // Non-fatal; history only visible to owners.
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (!activeUser || role !== "owner") return;
    let active = true;
    void Promise.resolve().then(() => (active ? loadHistory() : undefined));
    return () => { active = false; };
  }, [activeUser, role, loadHistory]);

  const runScreening = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<ScreeningResult>("/api/screening/run", {
        method: "POST",
        body: JSON.stringify({
          consentCode: consentCode.replace(/\D/g, ""),
          applicantPhone: applicantPhone.trim() || undefined,
        }),
      });
      setResult(res);
      setRevealNid(false);
      setConsentCode("");
      await loadHistory();
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : t("ui.screen.runError"));
    } finally {
      setBusy(false);
    }
  };

  const downloadResultPdf = async () => {
    if (!result) return;
    await downloadScreeningReportPdf(
      result.check,
      toUserRow(result.tenant, result.check.created_at),
      result.score,
      window.location.origin,
      {
        ref: result.ref,
        scoreValue: result.score?.total_score ?? 70,
        tierLabel: tierLabel(result.score?.tier ?? result.check.verdict_tier),
        verifiedCount: result.stats.verified_count,
        onTimeCount: result.stats.on_time_count,
        lateCount: result.stats.late_count,
        requesterName: activeUser?.full_name,
        consentRef: result.consentRef,
        nationalIdDisplay: revealNid ? result.revealableNationalId : result.tenant.national_id_masked,
      },
    );
  };

  const downloadHistoryPdf = async (item: ScreeningHistoryItem) => {
    const scoreRow: TrustScoreRow | null = item.score
      ? { user_id: item.tenant.id, total_score: item.score.total_score, tier: item.score.tier, passport_code: "", updated_at: item.check.created_at }
      : null;
    await downloadScreeningReportPdf(
      item.check,
      toUserRow(item.tenant, item.check.created_at),
      scoreRow,
      window.location.origin,
      {
        ref: item.ref,
        scoreValue: item.score?.total_score ?? 70,
        tierLabel: tierLabel(item.score?.tier ?? item.check.verdict_tier),
        verifiedCount: item.stats.verified_count,
        onTimeCount: item.stats.on_time_count,
        lateCount: item.stats.late_count,
        requesterName: activeUser?.full_name,
        nationalIdDisplay: item.tenant.national_id_masked,
      },
    );
  };

  const copyVerifyLink = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/verify/${ref}`);
      setCopied(ref);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  };

  if (role !== "owner") {
    return (
      <div className="flex flex-1 flex-col">
        <PageHeader eyebrow={t("screen.eyebrow")} title={t("ui.screen.accessTitle")} subtitle={t("ui.screen.accessBody")} />
        <EmptyState title={t("ui.screen.accessTitle")} body={t("ui.screen.accessBody")} />
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        eyebrow={t("screen.eyebrow")}
        title={t("ui.screen.pageTitle")}
        subtitle={t("ui.screen.pageSubtitle")}
      />

      <div className="grid gap-5 lg:grid-cols-5">
        <form onSubmit={(e) => void runScreening(e)} className="executive-card h-fit space-y-4 p-5 sm:p-6 lg:col-span-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-trust" />
            <h2 className="font-display text-base font-bold text-ink">{t("ui.screen.runTitle")}</h2>
          </div>

          <div>
            <label htmlFor="screen-phone" className="mb-1.5 block text-xs font-semibold text-ink-muted">
              {t("ui.screen.phoneOptional")}
            </label>
            <input
              id="screen-phone"
              type="tel"
              value={applicantPhone}
              onChange={(e) => setApplicantPhone(e.target.value)}
              placeholder={t("ui.screen.phonePlaceholder")}
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-emerald-trust focus:outline-none"
            />
            <p className="mt-1 text-[0.68rem] text-ink-muted">{t("ui.screen.phoneHint")}</p>
          </div>

          <div>
            <label htmlFor="screen-pin" className="mb-1.5 block text-xs font-semibold text-ink-muted">
              {t("ui.screen.pinRequired")}
            </label>
            <input
              id="screen-pin"
              required
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              value={consentCode}
              onChange={(e) => setConsentCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="••••••"
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-3 text-center font-mono text-2xl font-bold tracking-[0.4em] text-ink focus:border-emerald-trust focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-line bg-surface-muted/50 p-3.5 text-xs text-ink-muted space-y-1.5">
            <p><strong className="text-ink">{t("ui.screen.feePerCheck")}</strong> {formatRwf(TENANT_SCREENING_FEE_RWF)}</p>
            <p>{t("ui.screen.askPin")}</p>
          </div>

          {error && <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-3 text-xs font-semibold text-red-600 dark:text-red-400">{error}</div>}

          <button type="submit" disabled={busy || consentCode.length !== 6}
            className="w-full rounded-xl bg-emerald-trust px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B7F75] disabled:opacity-50">
            {busy ? t("ui.screen.verifying") : t("ui.screen.runWithFee", { fee: formatRwf(TENANT_SCREENING_FEE_RWF) })}
          </button>
        </form>

        <div className="lg:col-span-3">
          {!result ? (
            <div className="executive-card flex h-full flex-col items-center justify-center p-8 text-center">
              <ShieldCheck className="h-10 w-10 text-emerald-trust/60" />
              <h2 className="mt-3 font-display text-lg font-bold text-ink">{t("ui.screen.protectedTitle")}</h2>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted">
                {t("ui.screen.protectedBody")}
              </p>
            </div>
          ) : (
            <section className="executive-card space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold text-emerald-trust">{result.ref}</p>
                  <h2 className="mt-1 font-display text-xl font-extrabold text-ink">{result.tenant.full_name}</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">{result.tenant.phone} · {t("ui.screen.kycStatus", { status: (result.tenant.kyc_status ?? "pending").toUpperCase() })}</p>
                </div>
                <span className="rounded-full bg-emerald-trust px-3 py-1 text-[0.65rem] font-bold uppercase text-white">{t("ui.status.pinConsentVerified")}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-trust/30 bg-accent-soft/40 p-4 text-center">
                  <p className="text-xs font-semibold text-ink-muted">{t("nav.score")}</p>
                  <p className="mt-1 font-display text-4xl font-extrabold text-emerald-trust">{result.score?.total_score ?? 70}<span className="text-base text-ink-muted">/100</span></p>
                  <p className="mt-1 text-xs font-bold text-champagne">{t(tierTranslationKey(result.score?.tier ?? result.check.verdict_tier))}</p>
                </div>
                <div className="space-y-2 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
                  <div className="flex justify-between"><span className="text-ink-muted">{t("ui.stat.verifiedRentMonths")}</span><span className="font-mono font-bold text-ink">{result.stats.verified_count}</span></div>
                  <div className="flex justify-between"><span className="text-ink-muted">{t("ui.stat.onTime")}</span><span className="font-mono font-semibold text-emerald-trust">{result.stats.on_time_count}</span></div>
                  <div className="flex justify-between"><span className="text-ink-muted">{t("ui.stat.withinGrace")}</span><span className="font-mono font-semibold text-ink">{result.stats.late_within_grace_count}</span></div>
                  <div className="flex justify-between"><span className="text-ink-muted">{t("ui.stat.latePastGrace")}</span><span className="font-mono font-semibold text-red-500">{result.stats.late_count}</span></div>
                  <div className="flex justify-between border-t border-line pt-2"><span className="text-ink-muted">{t("ui.stat.verifiedRentTotal")}</span><span className="font-mono font-bold text-ink">{formatRwf(result.stats.verified_rent_total_rwf)}</span></div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-muted/40 px-4 py-3 text-xs">
                <div>
                  <p className="text-ink-muted">{t("ui.common.nidMasked")}</p>
                  <p className="mt-0.5 font-mono font-bold tracking-wider text-ink">
                    {revealNid ? result.revealableNationalId : result.tenant.national_id_masked}
                  </p>
                </div>
                <button type="button" onClick={() => setRevealNid((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold text-ink">
                  {revealNid ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {revealNid ? t("ui.common.maskAgain") : t("ui.common.revealNid")}
                </button>
              </div>

              <p className="text-xs text-ink-muted">
                {t("ui.screen.consentRefLine", { code: result.consentRef, fee: formatRwf(result.check.screening_fee_rwf || TENANT_SCREENING_FEE_RWF) })}
                {revealNid ? ` ${t("ui.screen.pdfRevealedNote")}` : ` ${t("ui.screen.pdfMaskedNote")}`}
              </p>

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void downloadResultPdf()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
                  <Download className="h-3.5 w-3.5" /> {t("ui.screen.downloadReport")}
                </button>
                <Link href={`/verify/${result.ref}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink">
                  <QrCode className="h-3.5 w-3.5 text-emerald-trust" /> {t("ui.common.verifyQr")}
                </Link>
                <button type="button" onClick={() => void copyVerifyLink(result.ref)}
                  className="rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-emerald-trust">
                  {copied === result.ref ? t("ui.common.linkCopied") : t("ui.common.copyVerifyLink")}
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      <section className="executive-card mt-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-ink">{t("ui.screen.historyTitle", { count: history.length })}</h2>
          <span className="text-xs text-ink-muted">{t("ui.screen.historyNote")}</span>
        </div>
        {error && <ErrorBanner message={error} title={t("ui.screen.noticeTitle")} />}
        {loadingHistory ? (
          <p className="mt-4 text-xs text-ink-muted">{t("ui.screen.loadingHistory")}</p>
        ) : !history.length ? (
          <p className="mt-4 text-xs text-ink-muted">{t("ui.screen.noHistory")}</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                  <th className="py-2 pr-3">{t("ui.table.reference")}</th>
                  <th className="py-2 pr-3">{t("ui.table.applicant")}</th>
                  <th className="py-2 pr-3">{t("ui.table.nationalId")}</th>
                  <th className="py-2 pr-3">{t("ui.table.score")}</th>
                  <th className="py-2 pr-3">{t("ui.table.fee")}</th>
                  <th className="py-2 pr-3">{t("ui.table.date")}</th>
                  <th className="py-2 text-right">{t("ui.table.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {history.map((item) => (
                  <tr key={item.check.id}>
                    <td className="py-3 pr-3 font-mono font-semibold text-ink">{item.ref}</td>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-ink">{item.tenant.full_name}</p>
                      <p className="text-ink-muted">{item.tenant.phone}</p>
                    </td>
                    <td className="py-3 pr-3 font-mono text-ink-muted">{item.tenant.national_id_masked}</td>
                    <td className="py-3 pr-3">
                      <span className="font-mono font-bold text-emerald-trust">{item.score?.total_score ?? 70}/100</span>
                      <span className="block text-[0.62rem] text-ink-muted">{t(tierTranslationKey(item.score?.tier ?? item.check.verdict_tier))}</span>
                    </td>
                    <td className="py-3 pr-3 font-mono text-ink">{formatRwf(item.check.screening_fee_rwf || TENANT_SCREENING_FEE_RWF)}</td>
                    <td className="py-3 pr-3 text-ink-muted">{item.check.created_at.slice(0, 10)}</td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => void downloadHistoryPdf(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-trust px-2.5 py-1.5 text-[0.65rem] font-semibold text-white">
                          <Download className="h-3 w-3" /> PDF
                        </button>
                        <Link href={`/verify/${item.ref}`} className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[0.65rem] font-semibold text-ink">
                          {t("ui.common.verify")}
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <FeeLedgerPanel scopeLabel={t("ui.screen.ledgerScope", { name: activeUser?.full_name ?? "" })} />
    </div>
  );
}
