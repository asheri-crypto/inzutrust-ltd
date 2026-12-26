"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  ConsentKeyIcon,
  PassportIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { Badge, EmptyState, Field, PageHeader, S3 } from "@/components/Sprint3UI";
import { useAppContext } from "@/context/AppContext";
import { DEMO_USERS, type DemoUser } from "@/lib/demo-data";
import { downloadScreeningReportPdf } from "@/lib/sprint3-pdf";
import {
  computeRisk,
  formatMoney,
  getPassportChecks,
  makeReference,
  PASSPORT_CHECK_FEE_RWF,
  savePassportCheck,
  syncPassportChecks,
  TENANT_CONSENT_PINS,
  type PassportCheckRecord,
} from "@/lib/sprint3-store";

export default function LeaseScreeningPage() {
  const { t, users, activeUser } = useAppContext();
  const tenants = users.filter((u) => u.role === "tenant");
  const [tenantId, setTenantId] = useState("usr_jcm_001");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checks, setChecks] = useState<PassportCheckRecord[]>([]);
  const [active, setActive] = useState<PassportCheckRecord | null>(null);

  const refresh = useCallback(() => setChecks(getPassportChecks()), []);

  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(async () => {
      if (mounted) refresh();
      await syncPassportChecks();
      if (mounted) refresh();
    });
    return () => {
      mounted = false;
    };
  }, [refresh]);

  const selectedTenant: DemoUser =
    tenants.find((u) => u.id === tenantId) ?? DEMO_USERS[0];

  const runCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const expected = TENANT_CONSENT_PINS[selectedTenant.id];
    if (!expected || pin.trim() !== expected) {
      setError(t("screen.invalidPin"));
      setActive(null);
      return;
    }
    setError("");
    setBusy(true);
    const { riskLevel, recommendedAdvanceMonths } = computeRisk(
      selectedTenant.score,
      selectedTenant.streak_months,
    );
    const record = savePassportCheck({
      owner_id: activeUser.id,
      owner_name: activeUser.full_name,
      tenant_id: selectedTenant.id,
      tenant_name: selectedTenant.full_name,
      consent_pin: "••••••",
      fee_rwf: PASSPORT_CHECK_FEE_RWF,
      trust_score: selectedTenant.score,
      risk_level: riskLevel,
      recommended_advance_months: recommendedAdvanceMonths,
      report_ref: makeReference("PSP"),
    });
    await Promise.resolve();
    setBusy(false);
    setActive(record);
    setPin("");
    refresh();
  };

  const recommendationKey =
    active?.risk_level === "Low"
      ? "screen.recommendationLow"
      : active?.risk_level === "Moderate"
        ? "screen.recommendationModerate"
        : "screen.recommendationHigh";

  return (
    <div>
      <PageHeader
        eyebrow={t("screen.eyebrow")}
        title={t("screen.title")}
        subtitle={t("screen.subtitle")}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        {/* Consent PIN form */}
        <section className="executive-card p-5 lg:col-span-2">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <ConsentKeyIcon size={23} />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-ink">{t("screen.pinLabel")}</h2>
              <p className="text-xs text-ink-muted">{t("brand.compliance")}</p>
            </div>
          </div>

          <form onSubmit={runCheck} className="mt-5 space-y-4">
            <Field label={t("screen.tenantIdentity")}>
              <select
                className={S3.input}
                value={tenantId}
                onChange={(e) => {
                  setTenantId(e.target.value);
                  setPin("");
                  setError("");
                }}
              >
                {tenants.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} · Score {u.score}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("screen.pinLabel")} hint={t("screen.pinHint")}>
              <input
                required
                inputMode="numeric"
                maxLength={6}
                className={`${S3.input} font-mono text-lg tracking-[0.4em]`}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                placeholder="••••••"
              />
            </Field>
            <div className="flex items-center justify-between rounded-xl border border-line bg-surface-muted/50 px-3 py-2.5 text-xs">
              <span className="text-ink-muted">{t("screen.feeNote")}</span>
              <strong className="font-mono text-emerald-trust">
                {formatMoney(PASSPORT_CHECK_FEE_RWF)}
              </strong>
            </div>
            {error && (
              <p className="flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400">
                <ShieldAlert className="h-4 w-4" />
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className={`${S3.btnPrimary} w-full`}>
              <Lock className="h-4 w-4" />
              {busy ? t("screen.checking") : t("screen.runCheck")}
            </button>
            <p className="text-[0.7rem] leading-relaxed text-ink-muted">
              {t("screen.consentNotice")}
            </p>
          </form>
        </section>

        {/* Notarized report */}
        <section className="lg:col-span-3">
          {active ? (
            <div className="executive-card decorative border-emerald-trust/40 bg-obsidian p-0 text-white">
              <div className="border-b border-white/10 px-6 py-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#D97706]/20 text-[#FCD34D]">
                      <PassportIcon size={24} />
                    </span>
                    <div>
                      <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-[#FCD34D]">
                        {t("screen.notarized")}
                      </p>
                      <h2 className="font-display text-lg font-bold">{t("screen.reportTitle")}</h2>
                    </div>
                  </div>
                  <Badge tone={active.risk_level === "Low" ? "emerald" : active.risk_level === "Moderate" ? "gold" : "red"}>
                    {active.risk_level} RISK
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-3">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[0.68rem] text-slate-400">{t("screen.tenantIdentity")}</p>
                  <p className="mt-1 font-display text-base font-bold">{active.tenant_name}</p>
                  <p className="font-mono text-[0.68rem] text-slate-400">{active.report_ref}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[0.68rem] text-slate-400">{t("owner3.score")}</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#FCD34D]">
                    {active.trust_score} <span className="text-xs font-normal text-slate-400">/ 1000</span>
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[0.68rem] text-slate-400">{t("screen.advanceMonths")}</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-emerald-300">
                    {active.recommended_advance_months}
                  </p>
                </div>
              </div>

              <div className="px-6 pb-6">
                <div className="flex items-start gap-3 rounded-xl border border-emerald-trust/40 bg-emerald-trust/10 p-4">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                  <p className="text-xs leading-relaxed text-emerald-100">{t(recommendationKey)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const tenant =
                      tenants.find((u) => u.id === active.tenant_id) ?? DEMO_USERS[0];
                    void downloadScreeningReportPdf(active, {
                      full_name: tenant.full_name,
                      national_id: tenant.national_id,
                      tin: tenant.tin,
                      score: tenant.score,
                      streak_months: tenant.streak_months,
                    });
                  }}
                  className={`${S3.btnPrimary} mt-4 w-full`}
                >
                  <Download className="h-4 w-4" />
                  {t("screen.downloadReport")}
                </button>
              </div>
            </div>
          ) : (
            <div className="executive-card flex min-h-[22rem] flex-col items-center justify-center p-8 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-soft text-emerald-trust">
                <VerifiedSealIcon size={34} />
              </span>
              <h2 className="mt-4 font-display text-lg font-bold text-ink">{t("screen.reportTitle")}</h2>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted">
                {t("screen.subtitle")}
              </p>
              <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface-muted px-3 py-1.5 font-mono text-[0.65rem] text-ink-muted">
                <Lock className="h-3.5 w-3.5 text-champagne" />
                {t("screen.pinHint")}
              </div>
              <p className="mt-3 text-[0.68rem] text-ink-muted">
                {t("screen.consentNotice")}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Audit of checks */}
      <section className="executive-card mt-6 p-5">
        <h2 className="font-display text-base font-bold text-ink">{t("screen.recentChecks")}</h2>
        {checks.length === 0 ? (
          <div className="mt-4"><EmptyState>{t("screen.noChecks")}</EmptyState></div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse">
              <thead>
                <tr className="border-b border-line">
                  <th className={S3.th}>{t("screen.checkRef")}</th>
                  <th className={S3.th}>{t("screen.tenantIdentity")}</th>
                  <th className={S3.th}>{t("notify.checkedBy")}</th>
                  <th className={S3.th}>{t("owner3.score")}</th>
                  <th className={S3.th}>{t("screen.riskLevel")}</th>
                  <th className={S3.th}>{t("screen.advanceMonths")}</th>
                </tr>
              </thead>
              <tbody>
                {checks.map((item) => (
                  <tr key={item.id} className="border-b border-line/70 last:border-0">
                    <td className={`${S3.td} font-mono`}>{item.report_ref}</td>
                    <td className={`${S3.td} font-semibold`}>{item.tenant_name}</td>
                    <td className={S3.td}>{item.owner_name}</td>
                    <td className={`${S3.td} font-mono`}>{item.trust_score}</td>
                    <td className={S3.td}>
                      <Badge tone={item.risk_level === "Low" ? "emerald" : item.risk_level === "Moderate" ? "gold" : "red"}>
                        {item.risk_level}
                      </Badge>
                    </td>
                    <td className={`${S3.td} font-mono`}>{item.recommended_advance_months}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
