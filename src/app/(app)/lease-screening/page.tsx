"use client";

import { useEffect, useState } from "react";
import { Download, ShieldCheck } from "lucide-react";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { downloadScreeningReportPdf } from "@/lib/production-pdf";
import { TENANT_SCREENING_FEE_RWF, fetchRows, formatRwf, insertRow, type PassportCheckRow, type TrustScoreRow, type UserRow } from "@/lib/data";

export default function LeaseScreeningPage() {
  const { t, users: allUsers, scores, activeUser, refresh } = useAppContext();
  const [checks, setChecks] = useState<PassportCheckRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchRows<PassportCheckRow>("passport_checks", { order: ["created_at", { ascending: false }] }).then((res) => {
      if (!active) return;
      setChecks(res.rows);
      setError(res.error);
    });
    return () => { active = false; };
  }, []);

  const tenants = allUsers.filter((u) => !u.owner_invite_code);
  const runCheck = async (tenant: UserRow) => {
    setBusyId(tenant.id);
    setError(null);
    const { error: insertError } = await insertRow<PassportCheckRow>("passport_checks", {
      tenant_id: tenant.id,
      screening_fee_rwf: TENANT_SCREENING_FEE_RWF,
    });
    setBusyId(null);
    if (insertError) { setError(insertError); return; }
    setNotice(`${formatRwf(TENANT_SCREENING_FEE_RWF)} screening fee recorded in Supabase for ${tenant.full_name}`);
    refresh();
    const res = await fetchRows<PassportCheckRow>("passport_checks", { eq: { tenant_id: tenant.id }, order: ["created_at", { ascending: false }], limit: 1 });
    if (res.rows[0]) setChecks((prev) => [res.rows[0], ...prev]);
  };

  const exportReport = async (check: PassportCheckRow) => {
    const tenant = allUsers.find((u) => u.id === check.tenant_id) ?? null;
    const score = scores.find((s) => s.user_id === check.tenant_id) ?? null;
    await downloadScreeningReportPdf(check, tenant, score as TrustScoreRow | null);
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        eyebrow={t("screen.eyebrow")}
        title={t("screen.title")}
        subtitle={t("screen.subtitle")}
      />
      {error && <ErrorBanner message={error} />}
      {notice && <p className="mb-4 rounded-xl border border-emerald-trust/30 bg-accent-soft/50 px-4 py-2.5 text-xs font-semibold text-emerald-trust">{notice}</p>}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Registered tenants" value={String(tenants.length)} />
        <StatCard label={t("screen.recentChecks")} value={String(checks.length)} accent="gold" />
        <StatCard label={t("ledger.screeningFee")} value={formatRwf(TENANT_SCREENING_FEE_RWF)} accent="neutral" />
      </div>

      <section className="executive-card mt-5 p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-trust" />
          <h2 className="font-display text-base font-bold text-ink">{t("screen.tenantIdentity")}</h2>
        </div>
        {!tenants.length ? (
          <div className="mt-4">
            <EmptyState title={t("empty.checks")} body={t("auth.registerHint")} />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                  <th className="py-2 pr-3">{t("auth.fullName")}</th>
                  <th className="py-2 pr-3">{t("auth.phone")}</th>
                  <th className="py-2 pr-3">{t("score.currentScore")}</th>
                  <th className="py-2 text-right">{t("screen.runCheck")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {tenants.map((tenant) => {
                  const score = scores.find((s) => s.user_id === tenant.id);
                  return (
                    <tr key={tenant.id}>
                      <td className="py-3 pr-3 font-semibold text-ink">{tenant.full_name}</td>
                      <td className="py-3 pr-3 font-mono text-ink-muted">{tenant.phone}</td>
                      <td className="py-3 pr-3 font-mono font-bold text-emerald-trust">{score?.total_score ?? 70}/1000</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          disabled={busyId === tenant.id}
                          onClick={() => void runCheck(tenant)}
                          className="rounded-lg bg-emerald-trust px-3 py-1.5 text-[0.68rem] font-semibold text-white disabled:opacity-50"
                        >
                          {busyId === tenant.id ? t("screen.checking") : `${t("screen.runCheck")} · 1,000 RWF`}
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
          <h2 className="font-display text-base font-bold text-ink">{t("screen.recentChecks")}</h2>
          <div className="mt-3 space-y-2">
            {checks.map((check) => (
              <div key={check.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-muted/50 px-4 py-3 text-xs">
                <div>
                  <p className="font-semibold text-ink">{allUsers.find((u) => u.id === check.tenant_id)?.full_name ?? check.tenant_id}</p>
                  <p className="mt-0.5 font-mono text-ink-muted">{check.created_at.slice(0, 10)} · {formatRwf(check.screening_fee_rwf || TENANT_SCREENING_FEE_RWF)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void exportReport(check)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-trust/40 bg-accent-soft/40 px-3 py-1.5 text-[0.68rem] font-semibold text-emerald-trust"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t("screen.downloadReport")}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      {!activeUser && <p className="mt-4 text-xs text-ink-muted">{t("live.hint")}</p>}
    </div>
  );
}
