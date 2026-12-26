"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Lock, ShieldAlert } from "lucide-react";
import {
  BankLandmarkIcon,
  CertificateIcon,
  ConsentKeyIcon,
  QrVerifyIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { Badge, EmptyState, Field, PageHeader, S3 } from "@/components/Sprint3UI";
import { useAppContext } from "@/context/AppContext";
import { DEMO_USERS, type DemoUser } from "@/lib/demo-data";
import { downloadBankIntegrityCertificatePdf } from "@/lib/sprint3-pdf";
import {
  BANK_CHECK_FEE_RWF,
  computeAffordability,
  formatMoney,
  getBankChecks,
  getInstitutions,
  makeReference,
  saveBankCheck,
  syncBankChecks,
  syncInstitutions,
  TENANT_CONSENT_PINS,
  type BankIntegrityCheckRecord,
  type FinancialInstitutionRecord,
} from "@/lib/sprint3-store";

export default function BankPortalPage() {
  const { t, activeUser } = useAppContext();
  const [institutions, setInstitutions] = useState<FinancialInstitutionRecord[]>([]);
  const [checks, setChecks] = useState<BankIntegrityCheckRecord[]>([]);
  const [institutionId, setInstitutionId] = useState("fin_kcb_001");
  const [officer, setOfficer] = useState(activeUser.full_name);
  const [phone, setPhone] = useState("+250 788 312 440");
  const [nationalId, setNationalId] = useState("1 97 04 1989 003 42 8");
  const [pin, setPin] = useState("");
  const [loanAmount, setLoanAmount] = useState("3000000");
  const [error, setError] = useState("");
  const [certificate, setCertificate] = useState<BankIntegrityCheckRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");

  const institution = institutions.find((i) => i.id === institutionId) ?? institutions[0];

  const refresh = useCallback(() => {
    setInstitutions(getInstitutions());
    setChecks(getBankChecks());
  }, []);

  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(async () => {
      if (mounted) refresh();
      await Promise.allSettled([syncInstitutions(), syncBankChecks()]);
      if (mounted) refresh();
    });
    return () => {
      mounted = false;
    };
  }, [refresh]);

  const verifyUrl = certificate
    ? `https://inzutrust.rw/verify/${certificate.certificate_ref}`
    : "https://inzutrust.rw/verify";

  useEffect(() => {
    if (!certificate) return;
    let mounted = true;
    void import("qrcode").then((QRCode) =>
      QRCode.toDataURL(verifyUrl, { width: 180, margin: 1, color: { dark: "#0F172A", light: "#FFFFFF" } }),
    ).then((url) => {
      if (mounted) setQrDataUrl(url);
    }).catch(() => {
      if (mounted) setQrDataUrl("");
    });
    return () => {
      mounted = false;
    };
  }, [certificate, verifyUrl]);

  const runCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = nationalId.replace(/\D/g, "");
    const amount = Number(loanAmount);
    const pinValue = pin.trim();
    if ((digits.length !== 15 && digits.length !== 16) || phone.trim().length < 9 || !Number.isFinite(amount) || amount < 100000) {
      setError(t("owner3.formRequired"));
      setCertificate(null);
      return;
    }
    const tenant: DemoUser | undefined = DEMO_USERS.find(
      (u) => u.role === "tenant" && u.national_id.replace(/\D/g, "") === digits,
    );
    const expectedPin = tenant ? TENANT_CONSENT_PINS[tenant.id] : undefined;
    if (!tenant || !expectedPin || pinValue !== expectedPin) {
      setError(tenant ? t("bank.invalidPin") : t("bank.tenantNotFound"));
      setCertificate(null);
      return;
    }
    const phoneDigits = phone.replace(/\D/g, "");
    if (!tenant.phone.replace(/\D/g, "").endsWith(phoneDigits.slice(-9))) {
      setError(t("bank.tenantNotFound"));
      setCertificate(null);
      return;
    }

    setError("");
    const { debtToRentPct, affordability } = computeAffordability(amount, tenant.monthly_amount_rwf);
    const record = saveBankCheck({
      institution_id: institution?.id ?? "fin_kcb_001",
      institution_name: institution?.name ?? "Kigali Commercial Bank",
      loan_officer: officer.trim() || activeUser.full_name,
      applicant_name: tenant.full_name,
      applicant_phone: phone.trim(),
      applicant_national_id: nationalId.trim(),
      consent_pin: "••••••",
      loan_amount_rwf: amount,
      fee_rwf: BANK_CHECK_FEE_RWF,
      integrity_score: Math.min(100, Math.round(tenant.score / 10)),
      monthly_rent_commitment_rwf: tenant.monthly_amount_rwf,
      on_time_streak_months: tenant.streak_months,
      debt_to_rent_pct: debtToRentPct,
      affordability,
      certificate_ref: makeReference("BIC"),
    });
    setCertificate(record);
    setPin("");
    refresh();
  };

  const matchingTenant = certificate
    ? DEMO_USERS.find((u) => u.full_name === certificate.applicant_name)
    : undefined;

  return (
    <div>
      <PageHeader
        eyebrow={t("bank.eyebrow")}
        title={`${institution?.name ?? "Kigali Commercial Bank"} — ${institution?.branch ?? "Nyarugenge Branch"}`}
        subtitle={t("bank.title")}
      />

      {/* Exact compliance banner */}
      <div className="executive-card decorative mb-6 flex items-center gap-4 bg-obsidian px-5 py-4 text-white">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D97706]/20 text-[#FCD34D]">
          <BankLandmarkIcon size={24} />
        </span>
        <div>
          <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-[#FCD34D]">
            {t("bank.title")}
          </p>
          <p className="mt-1 text-sm font-bold leading-snug">{t("bank.banner")}</p>
          <p className="mt-1 text-[0.7rem] text-slate-400">{t("bank.nonCrb")}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        {/* Verification form */}
        <section className="executive-card p-5 lg:col-span-2">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <ConsentKeyIcon size={22} />
            </span>
            <h2 className="font-display text-base font-bold text-ink">{t("bank.title")}</h2>
          </div>
          <form onSubmit={runCheck} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t("bank.institution")}>
                <select
                  className={S3.input}
                  value={institutionId}
                  onChange={(e) => setInstitutionId(e.target.value)}
                >
                  {institutions.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </Field>
              <Field label={t("bank.officer")}>
                <input className={S3.input} value={officer} onChange={(e) => setOfficer(e.target.value)} />
              </Field>
            </div>
            <Field label={t("bank.applicantPhone")}>
              <input
                required
                type="tel"
                className={S3.input}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+250 788 312 440"
              />
            </Field>
            <Field label={t("bank.applicantId")}>
              <input
                required
                inputMode="numeric"
                maxLength={22}
                className={`${S3.input} font-mono`}
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder="1 97 04 1989 003 42 8"
              />
            </Field>
            <Field label={t("bank.loanAmount")}>
              <input
                required
                type="number"
                min={100000}
                className={`${S3.input} font-mono`}
                value={loanAmount}
                onChange={(e) => setLoanAmount(e.target.value)}
                placeholder="3000000"
              />
            </Field>
            <Field label={t("bank.pinLabel")} hint={t("bank.pinHint")}>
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
              <span className="text-ink-muted">{t("bank.feeNote")}</span>
              <strong className="font-mono text-emerald-trust">{formatMoney(BANK_CHECK_FEE_RWF)}</strong>
            </div>
            {error && (
              <p className="flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400">
                <ShieldAlert className="h-4 w-4" />{error}
              </p>
            )}
            <button type="submit" className={`${S3.btnPrimary} w-full`}>
              <Lock className="h-4 w-4" />
              {t("bank.runCheck")}
            </button>
          </form>
        </section>

        {/* Certificate */}
        <section className="lg:col-span-3">
          {certificate ? (
            <div className="executive-card decorative overflow-hidden border-[#D97706]/40 bg-obsidian p-0 text-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#D97706]/20 text-[#FCD34D]">
                    <CertificateIcon size={24} />
                  </span>
                  <div>
                    <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-[#FCD34D]">
                      {t("bank.certificateRef")}: {certificate.certificate_ref}
                    </p>
                    <h2 className="font-display text-lg font-bold">{t("bank.certificateTitle")}</h2>
                  </div>
                </div>
                <Badge tone="emerald">{t("bank.nonCrb")}</Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 p-6 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[0.65rem] text-slate-400">{t("bank.integrityScore")}</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#FCD34D]">
                    {certificate.integrity_score}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[0.65rem] text-slate-400">{t("bank.monthlyRent")}</p>
                  <p className="mt-1 font-display text-base font-extrabold text-emerald-300">
                    {formatMoney(certificate.monthly_rent_commitment_rwf)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[0.65rem] text-slate-400">{t("bank.onTimeStreak")}</p>
                  <p className="mt-1 font-display text-2xl font-extrabold">{certificate.on_time_streak_months} mo</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[0.65rem] text-slate-400">{t("bank.debtToRent")}</p>
                  <p className="mt-1 font-display text-xl font-extrabold">{certificate.debt_to_rent_pct}%</p>
                  <Badge tone={certificate.affordability === "Affordable" ? "emerald" : certificate.affordability === "Stretch" ? "gold" : "red"}>
                    {certificate.affordability}
                  </Badge>
                </div>
              </div>

              <div className="flex flex-col gap-4 border-t border-white/10 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  {qrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrDataUrl} alt="Verification QR" className="h-20 w-20 rounded-lg bg-white p-1" />
                  ) : (
                    <span className="flex h-20 w-20 items-center justify-center rounded-lg bg-white/10 text-slate-400">
                      <QrVerifyIcon size={30} />
                    </span>
                  )}
                  <div className="text-xs">
                    <p className="font-semibold">{certificate.applicant_name}</p>
                    <p className="font-mono text-[0.68rem] text-slate-400">{certificate.applicant_national_id}</p>
                    <p className="mt-1 font-mono text-[0.65rem] text-emerald-300">{verifyUrl}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void downloadBankIntegrityCertificatePdf(
                      certificate,
                      {
                        full_name: matchingTenant?.full_name ?? certificate.applicant_name,
                        national_id: matchingTenant?.national_id ?? certificate.applicant_national_id,
                        tin: matchingTenant?.tin ?? "—",
                        branch: institution?.branch,
                      },
                      verifyUrl,
                    )
                  }
                  className={`${S3.btnPrimary} shrink-0`}
                >
                  <Download className="h-4 w-4" />
                  {t("bank.downloadCertificate")}
                </button>
              </div>
              <div className="flex items-center gap-2 border-t border-white/10 bg-emerald-trust/15 px-6 py-3 text-[0.7rem] font-semibold text-emerald-200">
                <VerifiedSealIcon size={15} />
                VERIFIED AUTHENTIC DOCUMENT — INZUTRUST LTD · {t("bank.nonCrb")}
              </div>
            </div>
          ) : (
            <div className="executive-card flex min-h-[22rem] flex-col items-center justify-center p-8 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-soft text-emerald-trust">
                <CertificateIcon size={34} />
              </span>
              <h2 className="mt-4 font-display text-lg font-bold text-ink">{t("bank.certificateTitle")}</h2>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted">
                {t("bank.banner")}
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface-muted px-3 py-1.5 font-mono text-[0.65rem] text-ink-muted">
                <Lock className="h-3.5 w-3.5 text-champagne" />
                {t("bank.pinHint")}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Institutional check log */}
      <section className="executive-card mt-6 p-5">
        <h2 className="font-display text-base font-bold text-ink">{t("bank.checksLog")}</h2>
        {checks.length === 0 ? (
          <div className="mt-4"><EmptyState>{t("bank.noChecks")}</EmptyState></div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse">
              <thead>
                <tr className="border-b border-line">
                  <th className={S3.th}>{t("bank.certificateRef")}</th>
                  <th className={S3.th}>{t("reports.tenant")}</th>
                  <th className={S3.th}>{t("bank.institution")}</th>
                  <th className={S3.th}>{t("bank.integrityScore")}</th>
                  <th className={S3.th}>{t("bank.monthlyRent")}</th>
                  <th className={S3.th}>{t("bank.debtToRent")}</th>
                </tr>
              </thead>
              <tbody>
                {checks.map((c) => (
                  <tr key={c.id} className="border-b border-line/70 last:border-0">
                    <td className={`${S3.td} font-mono`}>{c.certificate_ref}</td>
                    <td className={`${S3.td} font-semibold`}>{c.applicant_name}</td>
                    <td className={S3.td}>{c.institution_name}</td>
                    <td className={`${S3.td} font-mono font-bold text-emerald-trust`}>{c.integrity_score} / 100</td>
                    <td className={`${S3.td} font-mono`}>{formatMoney(c.monthly_rent_commitment_rwf)}</td>
                    <td className={S3.td}>
                      <Badge tone={c.affordability === "Affordable" ? "emerald" : c.affordability === "Stretch" ? "gold" : "red"}>
                        {c.debt_to_rent_pct}% · {c.affordability}
                      </Badge>
                    </td>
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
