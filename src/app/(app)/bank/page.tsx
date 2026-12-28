"use client";

import { useEffect, useState } from "react";
import { Download, Search, ShieldCheck } from "lucide-react";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { downloadBankCertificatePdf } from "@/lib/production-pdf";
import {
  BANK_INTEGRITY_FEE_RWF,
  fetchRows,
  formatRwf,
  insertRow,
  type BankIntegrityCheckRow,
  type FinancialInstitutionRow,
  type LeaseRow,
  type PaymentRow,
  type UserRow,
} from "@/lib/data";

export default function BankPortalPage() {
  const { t, users, scores } = useAppContext();
  const [query, setQuery] = useState("");
  const [institutions, setInstitutions] = useState<FinancialInstitutionRow[]>([]);
  const [institutionId, setInstitutionId] = useState("");
  const [checks, setChecks] = useState<BankIntegrityCheckRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchRows<FinancialInstitutionRow>("financial_institutions", { limit: 100 }),
      fetchRows<BankIntegrityCheckRow>("bank_integrity_checks", { order: ["created_at", { ascending: false }] }),
      fetchRows<PaymentRow>("payments", { limit: 500 }),
      fetchRows<LeaseRow>("leases", { limit: 500 }),
    ]).then(([instRes, checkRes, payRes, leaseRes]) => {
      if (!active) return;
      setInstitutions(instRes.rows);
      if (instRes.rows.length) setInstitutionId(instRes.rows[0].id);
      setChecks(checkRes.rows);
      setPayments(payRes.rows);
      setLeases(leaseRes.rows);
      setError(instRes.error ?? checkRes.error ?? payRes.error ?? leaseRes.error);
    });
    return () => { active = false; };
  }, []);

  const applicants = users.filter((u) => !u.owner_invite_code).filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return u.full_name.toLowerCase().includes(q) || u.phone.toLowerCase().includes(q) || u.national_id.includes(q.replace(/\D/g, ""));
  });

  const runCheck = async (tenant: UserRow) => {
    if (!institutionId) { setError("Register a financial institution in Supabase before running checks."); return; }
    setBusyId(tenant.id);
    setError(null);
    const tenantPayments = payments.filter((p) => p.tenant_id === tenant.id);
    const onTime = tenantPayments.filter((p) => (p.days_late ?? 0) === 0 && p.status !== "overdue").length;
    const scoreValue = tenantPayments.length
      ? Math.round((onTime / tenantPayments.length) * 100)
      : Math.min(100, Math.round((scores.find((s) => s.user_id === tenant.id)?.total_score ?? 70) / 10));
    const { row, error: insertError } = await insertRow<BankIntegrityCheckRow>("bank_integrity_checks", {
      tenant_id: tenant.id,
      institution_id: institutionId,
      integrity_score: scoreValue,
    });
    setBusyId(null);
    if (insertError || !row) { setError(insertError ?? "Could not record bank integrity check."); return; }
    setChecks((prev) => [row, ...prev]);
    setNotice(`${formatRwf(BANK_INTEGRITY_FEE_RWF)} bank integrity check saved for ${tenant.full_name}`);
  };

  const exportCertificate = async (check: BankIntegrityCheckRow) => {
    const tenant = users.find((u) => u.id === check.tenant_id) ?? null;
    const institution = institutions.find((i) => i.id === check.institution_id)?.institution_name ?? "Financial institution";
    await downloadBankCertificatePdf(check, tenant, institution);
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("bank.eyebrow")} title={t("bank.title")} subtitle={t("bank.banner")} />
      {error && <ErrorBanner message={error} />}
      {notice && <p className="mb-4 rounded-xl border border-emerald-trust/30 bg-accent-soft/50 px-4 py-2.5 text-xs font-semibold text-emerald-trust">{notice}</p>}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Live applicants" value={String(applicants.length)} />
        <StatCard label={t("bank.checksLog")} value={String(checks.length)} accent="gold" />
        <StatCard label={t("ledger.bankFee")} value={formatRwf(BANK_INTEGRITY_FEE_RWF)} accent="neutral" />
      </div>

      <section className="executive-card mt-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-trust" />
            <h2 className="font-display text-base font-bold text-ink">{t("bank.title")}</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2 text-xs">
              <Search className="h-3.5 w-3.5 text-ink-muted" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("common.search")} className="w-44 bg-transparent text-ink outline-none placeholder:text-ink-muted/60" />
            </div>
            <select value={institutionId} onChange={(e) => setInstitutionId(e.target.value)} className="rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink">
              {!institutions.length && <option value="">No institution in Supabase</option>}
              {institutions.map((i) => <option key={i.id} value={i.id}>{i.institution_name}</option>)}
            </select>
          </div>
        </div>

        {!applicants.length ? (
          <div className="mt-4">
            <EmptyState title={t("bank.tenantNotFound")} body={t("empty.checks")} />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                  <th className="py-2 pr-3">{t("auth.fullName")}</th>
                  <th className="py-2 pr-3">{t("bank.applicantId")}</th>
                  <th className="py-2 pr-3">{t("bank.monthlyRent")}</th>
                  <th className="py-2 text-right">{t("bank.runCheck")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {applicants.map((applicant) => {
                  const lease = leases.find((l) => l.tenant_id === applicant.id);
                  return (
                    <tr key={applicant.id}>
                      <td className="py-3 pr-3 font-semibold text-ink">{applicant.full_name}</td>
                      <td className="py-3 pr-3 font-mono text-ink-muted">{applicant.national_id}</td>
                      <td className="py-3 pr-3 font-mono text-ink">{formatRwf((lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0))}</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          disabled={busyId === applicant.id || !institutionId}
                          onClick={() => void runCheck(applicant)}
                          className="rounded-lg bg-emerald-trust px-3 py-1.5 text-[0.68rem] font-semibold text-white disabled:opacity-50"
                        >
                          {busyId === applicant.id ? t("screen.checking") : `${t("bank.runCheck")} · 3,000 RWF`}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!!checks.length && (
        <section className="executive-card mt-5 p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("bank.checksLog")}</h2>
          <div className="mt-3 space-y-2">
            {checks.map((check) => (
              <div key={check.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-muted/50 px-4 py-3 text-xs">
                <div>
                  <p className="font-semibold text-ink">{users.find((u) => u.id === check.tenant_id)?.full_name ?? check.tenant_id}</p>
                  <p className="mt-0.5 font-mono text-ink-muted">
                    {institutions.find((i) => i.id === check.institution_id)?.institution_name ?? "-"} · {check.integrity_score}/100 · {check.created_at.slice(0, 10)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void exportCertificate(check)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-trust/40 bg-accent-soft/40 px-3 py-1.5 text-[0.68rem] font-semibold text-emerald-trust"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t("bank.downloadCertificate")}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
