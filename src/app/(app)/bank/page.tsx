"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Download, Eye, EyeOff, Landmark, QrCode } from "lucide-react";
import { FeeLedgerPanel } from "@/components/FeeLedgerPanel";
import { EmptyState, PageHeader } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { apiFetch } from "@/lib/auth";
import { downloadBankCertificatePdf } from "@/lib/production-pdf";
import {
  BANK_INTEGRITY_FEE_RWF,
  formatRwf,
  type BankIntegrityCheckRow,
  type UserRow,
} from "@/lib/data";
import type { TranslationKey } from "@/lib/i18n";

interface InstitutionOption {
  id: string | null;
  institution_name: string;
  institution_type: string | null;
}

interface BankResult {
  ref: string;
  check: BankIntegrityCheckRow;
  institution: { id: string | null; institution_name: string; institution_type: string };
  tenant: { id: string; full_name: string; phone: string; national_id_masked: string; kyc_status: string | null; tin_number: string | null };
  revealableNationalId: string;
  stats: { verified_count: number; on_time_count: number; late_count: number; consecutive_on_time_months: number; verified_rent_total_rwf: number };
  trust_score: number;
  fee_rwf: number;
}

interface BankHistoryItem {
  ref: string;
  check: BankIntegrityCheckRow;
  institution_name: string;
  institution_type?: string;
  fee_rwf: number;
  tenant: { id: string; full_name: string; national_id_masked: string };
}

/** Official PDF certificates keep consistent English verdict labels. */
function bankVerdictLabel(verdict: string | null | undefined): string {
  if (verdict === "highly_reliable") return "Highly Reliable";
  if (verdict === "moderate_reliability") return "Moderate Reliability";
  if (verdict === "high_default_risk") return "High Default Risk";
  return "Moderate Reliability";
}

function bankVerdictKey(verdict: string | null | undefined): TranslationKey {
  if (verdict === "highly_reliable") return "ui.verdict.highlyReliable";
  if (verdict === "high_default_risk") return "ui.verdict.highDefaultRisk";
  return "ui.verdict.moderateReliability";
}

function toUserRow(t: { id: string; full_name: string; phone?: string; national_id_masked?: string; kyc_status?: string | null; tin_number?: string | null }, fallbackDate: string): UserRow {
  return {
    id: t.id,
    full_name: t.full_name,
    phone: t.phone ?? "",
    national_id: "",
    email: null,
    tin_number: t.tin_number ?? null,
    kyc_status: t.kyc_status ?? null,
    owner_invite_code: null,
    created_at: fallbackDate,
  };
}

export default function BankIntegrityPage() {
  const { activeUser, role, t } = useAppContext();
  const [institutions, setInstitutions] = useState<InstitutionOption[]>([]);
  const [selectedName, setSelectedName] = useState("");
  const [customName, setCustomName] = useState("");
  const [consentCode, setConsentCode] = useState("");
  const [applicantPhone, setApplicantPhone] = useState("");
  const [loanAmount, setLoanAmount] = useState("");
  const [result, setResult] = useState<BankResult | null>(null);
  const [revealNid, setRevealNid] = useState(false);
  const [history, setHistory] = useState<BankHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: BankHistoryItem[] }>("/api/bank/history");
      setHistory(res.items);
    } catch {
      // Only owners can list bank checks.
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void apiFetch<{ institutions: InstitutionOption[] }>("/api/bank/institutions")
      .then((res) => {
        if (!active) return;
        setInstitutions(res.institutions);
        setSelectedName((prev) => prev || res.institutions[0]?.institution_name || "__other");
      })
      .catch(() => {
        if (active) setSelectedName("__other");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!activeUser || role !== "owner") return;
    let active = true;
    void Promise.resolve().then(() => (active ? loadHistory() : undefined));
    return () => { active = false; };
  }, [activeUser, role, loadHistory]);

  const selectedInstitution = institutions.find((i) => i.institution_name === selectedName) ?? null;

  const runBankCheck = async (e: FormEvent) => {
    e.preventDefault();
    const institutionName = selectedName === "__other" ? customName.trim() : selectedName;
    if (!institutionName) {
      setError(t("ui.bank.selectInstitutionError"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<BankResult>("/api/bank/run", {
        method: "POST",
        body: JSON.stringify({
          consentCode: consentCode.replace(/\D/g, ""),
          applicantPhone: applicantPhone.trim() || undefined,
          institutionId: selectedInstitution?.id ?? undefined,
          institutionName,
          institutionType: selectedInstitution?.institution_type ?? undefined,
          loanAmountRwf: loanAmount.trim() ? Number(loanAmount) : undefined,
        }),
      });
      setResult(res);
      setRevealNid(false);
      setConsentCode("");
      await loadHistory();
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : t("ui.bank.runError"));
    } finally {
      setBusy(false);
    }
  };

  const downloadResultPdf = async () => {
    if (!result) return;
    await downloadBankCertificatePdf(
      result.check,
      toUserRow(result.tenant, result.check.created_at),
      result.institution.institution_name,
      window.location.origin,
      {
        ref: result.ref,
        verdictLabel: bankVerdictLabel(result.check.integrity_verdict),
        feeRwf: result.fee_rwf,
        verifiedMonthlyRent: result.check.verified_monthly_rent_rwf ?? undefined,
        loanAmount: result.check.loan_amount_requested_rwf ?? undefined,
        consecutiveMonths: result.check.consecutive_on_time_months ?? undefined,
        nationalIdDisplay: revealNid ? result.revealableNationalId : result.tenant.national_id_masked,
        institutionType: result.institution.institution_type,
      },
    );
  };

  const downloadHistoryPdf = async (item: BankHistoryItem) => {
    await downloadBankCertificatePdf(
      item.check,
      toUserRow({ id: item.tenant.id, full_name: item.tenant.full_name }, item.check.created_at),
      item.institution_name,
      window.location.origin,
      {
        ref: item.ref,
        verdictLabel: bankVerdictLabel(item.check.integrity_verdict),
        feeRwf: item.fee_rwf,
        verifiedMonthlyRent: item.check.verified_monthly_rent_rwf ?? undefined,
        loanAmount: item.check.loan_amount_requested_rwf ?? undefined,
        consecutiveMonths: item.check.consecutive_on_time_months ?? undefined,
        nationalIdDisplay: item.tenant.national_id_masked,
        institutionType: item.institution_type,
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
        <PageHeader eyebrow={t("bank.eyebrow")} title={t("ui.bank.accessTitle")} subtitle={t("bank.banner")} />
        <EmptyState
          title={t("ui.bank.accessTitle")}
          body={t("ui.bank.accessBody")}
          action={<Link href="/verify" className="inline-flex rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">{t("ui.bank.publicVerify")}</Link>}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        eyebrow={t("bank.eyebrow")}
        title={t("ui.bank.accessTitle")}
        subtitle={t("ui.bank.subtitle")}
      />

      <div className="grid gap-5 lg:grid-cols-5">
        <form onSubmit={(e) => void runBankCheck(e)} className="executive-card h-fit space-y-4 p-5 sm:p-6 lg:col-span-2">
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-emerald-trust" />
            <h2 className="font-display text-base font-bold text-ink">{t("ui.bank.newCertificate")}</h2>
          </div>

          <div>
            <label htmlFor="bank-inst" className="mb-1.5 block text-xs font-semibold text-ink-muted">{t("ui.bank.institutionRequired")}</label>
            <select id="bank-inst" value={selectedName} onChange={(e) => setSelectedName(e.target.value)}
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink">
              {institutions.map((inst) => (
                <option key={inst.institution_name} value={inst.institution_name}>
                  {inst.institution_name}{inst.institution_type ? ` · ${inst.institution_type}` : ""}
                </option>
              ))}
              <option value="__other">{t("ui.bank.otherInstitution")}</option>
            </select>
            {selectedName === "__other" && (
              <input required value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder={t("ui.bank.institutionPlaceholder")}
                className="mt-2 w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
            )}
          </div>

          <div>
            <label htmlFor="bank-loan" className="mb-1.5 block text-xs font-semibold text-ink-muted">{t("ui.bank.loanAmountOptional")}</label>
            <input id="bank-loan" type="number" min={0} value={loanAmount} onChange={(e) => setLoanAmount(e.target.value)} placeholder="e.g. 3000000"
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
          </div>

          <div>
            <label htmlFor="bank-phone" className="mb-1.5 block text-xs font-semibold text-ink-muted">{t("ui.bank.applicantPhoneOptional")}</label>
            <input id="bank-phone" type="tel" value={applicantPhone} onChange={(e) => setApplicantPhone(e.target.value)} placeholder="+250 7XX XXX XXX"
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
          </div>

          <div>
            <label htmlFor="bank-pin" className="mb-1.5 block text-xs font-semibold text-ink-muted">{t("bank.pinLabel")} *</label>
            <input id="bank-pin" required inputMode="numeric" pattern="\d{6}" maxLength={6}
              value={consentCode} onChange={(e) => setConsentCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="••••••"
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-3 text-center font-mono text-2xl font-bold tracking-[0.4em] text-ink" />
          </div>

          <div className="rounded-xl border border-line bg-surface-muted/50 p-3.5 text-xs text-ink-muted space-y-1.5">
            <p><strong className="text-ink">{t("ui.bank.certificateFee")}</strong> {formatRwf(BANK_INTEGRITY_FEE_RWF)}</p>
            <p>{t("ui.bank.feeExplainer")}</p>
          </div>

          {error && <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-3 text-xs font-semibold text-red-600 dark:text-red-400">{error}</div>}

          <button type="submit" disabled={busy || consentCode.length !== 6}
            className="w-full rounded-xl bg-emerald-trust px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B7F75] disabled:opacity-50">
            {busy ? t("ui.bank.computing") : t("ui.bank.runWithFee", { fee: formatRwf(BANK_INTEGRITY_FEE_RWF) })}
          </button>
        </form>

        <div className="lg:col-span-3">
          {!result ? (
            <div className="executive-card flex h-full flex-col items-center justify-center p-8 text-center">
              <Landmark className="h-10 w-10 text-emerald-trust/60" />
              <h2 className="mt-3 font-display text-lg font-bold text-ink">{t("ui.bank.proofTitle")}</h2>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted">
                {t("ui.bank.proofBody")}
              </p>
            </div>
          ) : (
            <section className="executive-card space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold text-emerald-trust">{result.ref}</p>
                  <h2 className="mt-1 font-display text-xl font-extrabold text-ink">{result.tenant.full_name}</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">{result.institution.institution_name} · {result.institution.institution_type}</p>
                </div>
                <span className="rounded-full bg-emerald-trust px-3 py-1 text-[0.65rem] font-bold uppercase text-white">
                  {t(bankVerdictKey(result.check.integrity_verdict))}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-trust/30 bg-accent-soft/40 p-4 text-center">
                  <p className="text-xs font-semibold text-ink-muted">{t("ui.doc.integrityScore")}</p>
                  <p className="mt-1 font-display text-4xl font-extrabold text-emerald-trust">{result.check.integrity_score}<span className="text-base text-ink-muted">/100</span></p>
                  <p className="mt-1 text-xs font-bold text-champagne">{t("ui.bank.trustScore", { score: result.trust_score })}</p>
                </div>
                <div className="space-y-2 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
                  <div className="flex justify-between"><span className="text-ink-muted">{t("ui.doc.verifiedMonthlyRent")}</span><span className="font-mono font-bold text-ink">{formatRwf(result.check.verified_monthly_rent_rwf ?? 0)}</span></div>
                  <div className="flex justify-between"><span className="text-ink-muted">{t("bank.onTimeStreak")}</span><span className="font-mono font-bold text-ink">{result.check.consecutive_on_time_months ?? 0}</span></div>
                  <div className="flex justify-between"><span className="text-ink-muted">{t("ui.bank.verifiedPaymentsLate")}</span><span className="font-mono font-semibold text-ink">{result.stats.verified_count} / {result.stats.late_count}</span></div>
                  {result.check.loan_amount_requested_rwf ? (
                    <div className="flex justify-between"><span className="text-ink-muted">{t("ui.doc.loanRequested")}</span><span className="font-mono font-semibold text-ink">{formatRwf(result.check.loan_amount_requested_rwf)}</span></div>
                  ) : null}
                  <div className="flex justify-between border-t border-line pt-2"><span className="text-ink-muted">{t("ui.doc.checkFee")}</span><span className="font-mono font-bold text-ink">{formatRwf(result.fee_rwf)}</span></div>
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

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void downloadResultPdf()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
                  <Download className="h-3.5 w-3.5" /> {t("ui.bank.downloadPdf")}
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
          <h2 className="font-display text-base font-bold text-ink">{t("ui.bank.issuedCertificates", { count: history.length })}</h2>
          <span className="text-xs text-ink-muted">{t("ui.bank.nidMaskedNote")}</span>
        </div>
        {loadingHistory ? (
          <p className="mt-4 text-xs text-ink-muted">{t("ui.bank.loading")}</p>
        ) : !history.length ? (
          <p className="mt-4 text-xs text-ink-muted">{t("ui.bank.noCertificates")}</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                  <th className="py-2 pr-3">{t("ui.table.reference")}</th>
                  <th className="py-2 pr-3">{t("ui.table.applicant")}</th>
                  <th className="py-2 pr-3">{t("ui.table.institution")}</th>
                  <th className="py-2 pr-3">{t("ui.table.integrity")}</th>
                  <th className="py-2 pr-3">{t("ui.table.fee")}</th>
                  <th className="py-2 text-right">{t("ui.table.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {history.map((item) => (
                  <tr key={item.check.id}>
                    <td className="py-3 pr-3 font-mono font-semibold text-ink">{item.ref}</td>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-ink">{item.tenant.full_name}</p>
                      <p className="font-mono text-[0.65rem] text-ink-muted">{item.tenant.national_id_masked}</p>
                    </td>
                    <td className="py-3 pr-3 text-ink">{item.institution_name}</td>
                    <td className="py-3 pr-3">
                      <span className="font-mono font-bold text-emerald-trust">{item.check.integrity_score}/100</span>
                      <span className="block text-[0.62rem] text-ink-muted">{t(bankVerdictKey(item.check.integrity_verdict))}</span>
                    </td>
                    <td className="py-3 pr-3 font-mono text-ink">{formatRwf(item.fee_rwf)}</td>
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

      <FeeLedgerPanel scopeLabel={t("ui.bank.ledgerScope", { name: activeUser?.full_name ?? "" })} />
    </div>
  );
}
