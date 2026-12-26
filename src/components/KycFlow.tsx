"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Lock,
  Moon,
  Sun,
} from "lucide-react";
import {
  BankLandmarkIcon,
  ConsentKeyIcon,
  PassportIcon,
  ReceiptSealIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { LanguagePills } from "@/components/LanguagePills";
import { useAppContext } from "@/context/AppContext";
import { getDefaultHref } from "@/lib/navigation";

interface FormState {
  full_name: string;
  national_id: string;
  phone: string;
  email: string;
  district: string;
  tin: string;
  rdb_number: string;
  employer_or_business: string;
  monthly_amount_rwf: string;
  property_address: string;
  consent1: boolean;
  consent2: boolean;
  consent3: boolean;
}

const DISTRICTS = [
  "Gasabo",
  "Kicukiro",
  "Nyarugenge",
  "Rulindo",
  "Gicumbi",
  "Musanze",
  "Huye",
  "Rubavu",
  "Other",
];

function formFromActiveUser(user: {
  full_name: string;
  national_id: string;
  phone: string;
  email: string;
  district: string;
  tin: string;
  employer_or_business: string;
  monthly_amount_rwf: number;
  property_address: string;
}): FormState {
  return {
    full_name: user.full_name,
    national_id: user.national_id,
    phone: user.phone,
    email: user.email,
    district: user.district,
    tin: user.tin,
    rdb_number: "RDB-" + user.tin.slice(0, 6),
    employer_or_business: user.employer_or_business,
    monthly_amount_rwf: user.monthly_amount_rwf ? String(user.monthly_amount_rwf) : "",
    property_address: user.property_address,
    consent1: false,
    consent2: false,
    consent3: false,
  };
}

/** Switching the live demo profile remounts the flow with that profile's prefilled details. */
export function KycFlow() {
  const { activeUser } = useAppContext();
  const searchParams = useSearchParams();
  return <KycFlowContent key={activeUser.id} roleParam={searchParams.get("role")} />;
}

function KycFlowContent({ roleParam }: { roleParam: string | null }) {
  const router = useRouter();
  const { t, activeUser, theme, toggleTheme, setKycVerified, kycVerified, dataSource } =
    useAppContext();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(() => formFromActiveUser(activeUser));
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, boolean>>>({});
  const [showErrorBanner, setShowErrorBanner] = useState(false);
  const [completedAt, setCompletedAt] = useState<string | null>(null);

  const steps = [
    { label: "kyc.step1", icon: PassportIcon },
    { label: "kyc.step2", icon: BankLandmarkIcon },
    { label: "kyc.step3", icon: ConsentKeyIcon },
    { label: "kyc.step4", icon: ReceiptSealIcon },
  ];

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: false }));
    setShowErrorBanner(false);
  };

  const validateStep = (index: number) => {
    const next: Partial<Record<keyof FormState, boolean>> = {};
    if (index === 0) {
      if (!form.full_name.trim()) next.full_name = true;
      if (!form.national_id.trim()) next.national_id = true;
      if (!form.phone.trim()) next.phone = true;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = true;
      if (!form.district.trim()) next.district = true;
    } else if (index === 1) {
      if (!/^\d{6,14}$/.test(form.tin.replace(/\s/g, ""))) next.tin = true;
      if (!form.rdb_number.trim()) next.rdb_number = true;
      if (!form.employer_or_business.trim()) next.employer_or_business = true;
      if (activeUser.role !== "bank" && Number(form.monthly_amount_rwf) <= 0) {
        next.monthly_amount_rwf = true;
      }
      if (!form.property_address.trim()) next.property_address = true;
    } else if (index === 2) {
      if (!form.consent1) next.consent1 = true;
      if (!form.consent2) next.consent2 = true;
      if (!form.consent3) next.consent3 = true;
    }
    setErrors(next);
    setShowErrorBanner(Object.keys(next).length > 0);
    return Object.keys(next).length === 0;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(s + 1, 3));
  };

  const handleSubmit = () => {
    if (!validateStep(2)) {
      setStep(2);
      return;
    }
    const stamp = new Date().toLocaleString("en-GB", { hour12: false });
    setCompletedAt(stamp);
    setKycVerified(true);
  };

  const destination = useMemo(
    () => getDefaultHref(roleParam === "owner" || roleParam === "tenant" ? roleParam : activeUser.role),
    [roleParam, activeUser.role],
  );

  const inputClass = (key: keyof FormState) =>
    `w-full rounded-xl border bg-canvas px-4 py-3 text-sm text-ink placeholder:text-ink-muted/60 focus:border-emerald-trust focus:outline-none ${
      errors[key] ? "border-red-500 ring-1 ring-red-500/40" : "border-line"
    }`;

  const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted";

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label={t("shell.returnGateway")}>
              <InzuTrustLogo size="sm" />
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t("shell.returnGateway")}
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs text-ink-muted">
              {t("common.step")} {step + 1} {t("common.of")} 4
            </span>
            <LanguagePills compact />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t("prefs.theme")}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-ink"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-champagne" />
              ) : (
                <Moon className="h-4 w-4 text-obsidian" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 pb-28 sm:px-6 lg:px-8 lg:py-9">
        <div className="mb-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-trust/30 bg-accent-soft/60 px-3 py-1 text-xs font-semibold text-emerald-trust">
            <VerifiedSealIcon size={15} />
            {t("kyc.eyebrow")}
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
            {t("kyc.title")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
            {t("kyc.subtitle")}
          </p>
        </div>

        <div className="grid flex-1 gap-6 lg:grid-cols-[minmax(0,1fr)_288px]">
          <div className="executive-card flex flex-col p-6 sm:p-8">
            {/* Stepper */}
            <ol className="mb-8 grid grid-cols-4 gap-2">
              {steps.map((item, index) => {
                const Icon = item.icon;
                const done = completedAt !== null || index < step;
                const current = index === step && completedAt === null;
                return (
                  <li key={item.label} className="flex flex-col items-center text-center">
                    <div className="flex w-full items-center">
                      <span className="h-0.5 flex-1 bg-line" />
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-colors ${
                          done
                            ? "border-emerald-trust bg-emerald-trust text-white"
                            : current
                              ? "border-champagne bg-gold-soft text-champagne"
                              : "border-line bg-surface-muted text-ink-muted"
                        }`}
                      >
                        {done ? <Check className="h-4 w-4" /> : <Icon size={17} />}
                      </span>
                      <span className="h-0.5 flex-1 bg-line" />
                    </div>
                    <span
                      className={`mt-2 text-[0.7rem] font-semibold sm:text-xs ${
                        current || done ? "text-ink" : "text-ink-muted"
                      }`}
                    >
                      {t(item.label as "kyc.step1")}
                    </span>
                  </li>
                );
              })}
            </ol>

            {completedAt ? (
              <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-trust text-white">
                  <CheckCircle2 className="h-9 w-9" />
                </span>
                <h2 className="card-heading mt-5 text-ink">{t("kyc.successTitle")}</h2>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
                  {t("kyc.successBody")}
                </p>
                <div className="mt-6 rounded-xl border border-line bg-surface-muted/70 px-5 py-3 text-xs text-ink-muted">
                  <span className="font-mono text-emerald-trust">{activeUser.full_name}</span>
                  <span className="mx-2">·</span>
                  <span className="font-mono">{completedAt}</span>
                </div>
                <button
                  type="button"
                  onClick={() => router.push(destination)}
                  className="mt-7 inline-flex items-center gap-2 rounded-xl bg-emerald-trust px-6 py-3 text-sm font-semibold text-white hover:bg-teal-700"
                >
                  {t("kyc.goToDashboard")}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="mb-6 border-b border-line pb-5">
                  <h2 className="card-heading text-ink">
                    {t(`kyc.step${step + 1}Title` as "kyc.step1Title")}
                  </h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    {t(`kyc.step${step + 1}Desc` as "kyc.step1Desc")}
                  </p>
                  {step <= 1 && (
                    <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-accent-soft/50 px-3 py-1.5 text-xs text-emerald-trust">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t("kyc.prefillHint")}
                    </p>
                  )}
                </div>

                {showErrorBanner && (
                  <div className="mb-5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-600 dark:text-red-300">
                    {step === 2 ? t("kyc.consentRequired") : t("kyc.errorTitle")}
                  </div>
                )}

                <div className="flex-1">
                  {step === 0 && (
                    <div className="grid gap-5 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className={labelClass} htmlFor="kyc-name">
                          {t("kyc.fullName")} *
                        </label>
                        <input
                          id="kyc-name"
                          value={form.full_name}
                          onChange={(e) => setField("full_name", e.target.value)}
                          className={inputClass("full_name")}
                          placeholder="Jean Claude Mugisha"
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="kyc-id">
                          {t("kyc.nationalId")} *
                        </label>
                        <input
                          id="kyc-id"
                          value={form.national_id}
                          onChange={(e) => setField("national_id", e.target.value)}
                          className={`${inputClass("national_id")} font-mono`}
                          placeholder="1 97 04 1989 003 42 8"
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="kyc-phone">
                          {t("kyc.phone")} *
                        </label>
                        <input
                          id="kyc-phone"
                          value={form.phone}
                          onChange={(e) => setField("phone", e.target.value)}
                          className={`${inputClass("phone")} font-mono`}
                          placeholder="+250 788 000 000"
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="kyc-email">
                          {t("kyc.email")} *
                        </label>
                        <input
                          id="kyc-email"
                          type="email"
                          value={form.email}
                          onChange={(e) => setField("email", e.target.value)}
                          className={inputClass("email")}
                          placeholder="name@example.rw"
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="kyc-district">
                          {t("kyc.district")} *
                        </label>
                        <select
                          id="kyc-district"
                          value={form.district}
                          onChange={(e) => setField("district", e.target.value)}
                          className={inputClass("district")}
                        >
                          {DISTRICTS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {step === 1 && (
                    <div className="grid gap-5 sm:grid-cols-2">
                      <div>
                        <label className={labelClass} htmlFor="kyc-tin">
                          {t("kyc.tin")} *
                        </label>
                        <input
                          id="kyc-tin"
                          value={form.tin}
                          onChange={(e) => setField("tin", e.target.value)}
                          className={`${inputClass("tin")} font-mono`}
                          placeholder="104982731"
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="kyc-rdb">
                          {t("kyc.rdbNumber")} *
                        </label>
                        <input
                          id="kyc-rdb"
                          value={form.rdb_number}
                          onChange={(e) => setField("rdb_number", e.target.value)}
                          className={`${inputClass("rdb_number")} font-mono`}
                          placeholder="RDB-104982"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelClass} htmlFor="kyc-employer">
                          {t("kyc.employerOrBusiness")} *
                        </label>
                        <input
                          id="kyc-employer"
                          value={form.employer_or_business}
                          onChange={(e) => setField("employer_or_business", e.target.value)}
                          className={inputClass("employer_or_business")}
                          placeholder="Company or business name"
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="kyc-income">
                          {t("kyc.monthlyIncome")} {activeUser.role === "bank" ? `(${t("common.optional")})` : "*"}
                        </label>
                        <input
                          id="kyc-income"
                          type="number"
                          min={0}
                          value={form.monthly_amount_rwf}
                          onChange={(e) => setField("monthly_amount_rwf", e.target.value)}
                          className={`${inputClass("monthly_amount_rwf")} font-mono`}
                          placeholder="450000"
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="kyc-address">
                          {t("kyc.propertyAddress")} *
                        </label>
                        <input
                          id="kyc-address"
                          value={form.property_address}
                          onChange={(e) => setField("property_address", e.target.value)}
                          className={inputClass("property_address")}
                          placeholder="KG 7 Ave, Kacyiru"
                        />
                      </div>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="space-y-5">
                      <div className="rounded-xl border border-champagne/40 bg-gold-soft/50 p-5">
                        <div className="flex items-start gap-3">
                          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-champagne" />
                          <div>
                            <p className="font-display text-base font-bold text-ink">
                              {t("kyc.lawTitle")}
                            </p>
                            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                              {t("kyc.lawBody")}
                            </p>
                          </div>
                        </div>
                      </div>

                      {([
                        ["consent1", "kyc.consent1"],
                        ["consent2", "kyc.consent2"],
                        ["consent3", "kyc.consent3"],
                      ] as const).map(([key, label]) => (
                        <label
                          key={key}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                            errors[key]
                              ? "border-red-500 bg-red-500/5"
                              : form[key]
                                ? "border-emerald-trust/60 bg-accent-soft/40"
                                : "border-line bg-canvas hover:border-emerald-trust/40"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={form[key]}
                            onChange={(e) => setField(key, e.target.checked)}
                            className="mt-0.5 h-4 w-4 accent-[#0D9488]"
                          />
                          <span className="text-sm leading-relaxed text-ink">{t(label)}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {step === 3 && (
                    <div className="space-y-5">
                      <div className="grid gap-4 sm:grid-cols-2">
                        {[
                          [t("kyc.fullName"), form.full_name],
                          [t("kyc.nationalId"), form.national_id],
                          [t("kyc.phone"), form.phone],
                          [t("kyc.email"), form.email],
                          [t("kyc.district"), form.district],
                          [t("kyc.tin"), form.tin],
                          [t("kyc.rdbNumber"), form.rdb_number],
                          [t("kyc.employerOrBusiness"), form.employer_or_business],
                          [t("kyc.monthlyIncome"), form.monthly_amount_rwf ? `RWF ${Number(form.monthly_amount_rwf).toLocaleString()}` : "—"],
                          [t("kyc.propertyAddress"), form.property_address],
                        ].map(([label, value]) => (
                          <div
                            key={label}
                            className="rounded-xl border border-line bg-canvas px-4 py-3"
                          >
                            <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-muted">
                              {label}
                            </p>
                            <p className="mt-1 break-words font-mono text-sm font-medium text-ink">
                              {value || "—"}
                            </p>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-3 rounded-xl border border-emerald-trust/40 bg-accent-soft/40 px-4 py-3">
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-trust" />
                        <p className="text-xs leading-relaxed text-ink">
                          {t("kyc.reviewNote")}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowErrorBanner(false);
                      setErrors({});
                      setStep((s) => Math.max(0, s - 1));
                    }}
                    disabled={step === 0}
                    className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    {t("common.back")}
                  </button>

                  {step < 3 ? (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-trust px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
                    >
                      {t("common.next")}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSubmit}
                      className="inline-flex items-center gap-2 rounded-xl bg-champagne px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
                    >
                      <VerifiedSealIcon size={16} />
                      {t("kyc.complete")}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Side compliance panel */}
          <aside className="flex flex-col gap-4">
            <div className="executive-card p-6">
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-ink-muted">
                {t("shell.demoAccount")}
              </p>
              <div className="mt-4 flex items-center gap-3">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-full font-display text-sm font-bold text-white"
                  style={{ backgroundColor: activeUser.accent }}
                >
                  {activeUser.initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{activeUser.full_name}</p>
                  <p className="truncate text-xs text-ink-muted">
                    {t(activeUser.labelKey)}
                  </p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
                <div>
                  <p className="text-[0.68rem] text-ink-muted">{t("demo.score")}</p>
                  <p className="font-mono text-xl font-bold text-emerald-trust">
                    {activeUser.score}
                  </p>
                </div>
                <div>
                  <p className="text-[0.68rem] text-ink-muted">{t("dash.trustScore")}</p>
                  <p className="font-display text-sm font-bold text-champagne">
                    {activeUser.tier}
                  </p>
                </div>
              </div>
              {activeUser.risk_note && (
                <p className="mt-4 rounded-lg border border-champagne/40 bg-gold-soft/50 px-3 py-2 text-xs text-ink-muted">
                  {activeUser.risk_note}
                </p>
              )}
            </div>

            <div className="executive-card flex-1 p-6">
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-ink-muted">
                {t("brand.compliance")}
              </p>
              <ul className="mt-4 space-y-3 text-xs leading-relaxed text-ink-muted">
                {steps.map((item, index) => (
                  <li key={item.label} className="flex items-center gap-2.5">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[0.65rem] font-bold ${
                        completedAt !== null || index < step
                          ? "bg-emerald-trust text-white"
                          : index === step
                            ? "bg-gold-soft text-champagne"
                            : "bg-surface-muted text-ink-muted"
                      }`}
                    >
                      {completedAt !== null || index < step ? "✓" : index + 1}
                    </span>
                    {t(item.label as "kyc.step1")}
                  </li>
                ))}
              </ul>
              <p className="mt-5 border-t border-line pt-4 text-[0.68rem] text-ink-muted">
                {dataSource === "supabase" ? t("common.online") : t("common.offline")} · Law N° 058/2021
              </p>
              {kycVerified && !completedAt && (
                <p className="mt-2 text-xs font-semibold text-emerald-trust">
                  {t("kyc.successTitle")}
                </p>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
