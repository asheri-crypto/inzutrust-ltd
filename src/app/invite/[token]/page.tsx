"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Lock, ShieldAlert } from "lucide-react";
import {
  ConsentKeyIcon,
  LinkInviteIcon,
  UssdPhoneIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { UssdSimulator } from "@/components/UssdSimulator";
import { markInvitationConfirmed } from "@/lib/sprint3-store";
import { useAppContext } from "@/context/AppContext";
import {
  completeInviteRegistration,
  formatRwf,
  getInvite,
  makeOtpCode,
  type InviteRecord,
} from "@/lib/store";

type Step = "details" | "otp" | "consent" | "success";

export default function InviteOnboardingPage() {
  const params = useParams<{ token: string }>();
  const token = Array.isArray(params?.token) ? params.token[0] : params?.token ?? "";
  const { t, setActiveUserId } = useAppContext();
  const [invite, setInvite] = useState<InviteRecord | undefined>();
  const [checked, setChecked] = useState(false);
  const [step, setStep] = useState<Step>("details");
  const [accurate, setAccurate] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpNotice, setOtpNotice] = useState("");
  const [consents, setConsents] = useState([false, false, false]);
  const [consentError, setConsentError] = useState("");
  const [ussdOpen, setUssdOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const found = getInvite(token);
      setInvite(found);
      if (found) setOtpCode(found.otp_code ?? "849210");
      setChecked(true);
    });
    return () => {
      active = false;
    };
  }, [token]);

  const registerInvite = (code?: string) => {
    const updated = completeInviteRegistration(token, code);
    if (updated) setInvite(updated);
    markInvitationConfirmed(token);
    setActiveUserId("usr_jcm_001");
    setStep("success");
  };

  const verifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.trim() !== otpCode) {
      setOtpError(t("invite.otpWrong"));
      return;
    }
    setOtpError("");
    setStep("consent");
  };

  const resendOtp = () => {
    const next = makeOtpCode();
    setOtpCode(next);
    setOtp("");
    setOtpError("");
    setOtpNotice(t("invite.otpSent"));
    setInvite((prev) => (prev ? { ...prev, otp_code: next } : prev));
  };

  return (
    <div className="min-h-screen bg-canvas px-4 py-8 text-ink sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" aria-label="INZUTRUST LTD home">
            <InzuTrustLogo tone="auto" size="md" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("invite.backGateway")}
          </Link>
        </div>

        {!checked ? (
          <div className="executive-card p-8 text-center text-sm text-ink-muted">
            {t("common.loading")}
          </div>
        ) : !invite ? (
          <div className="executive-card p-8">
            <div className="flex items-center gap-3 text-champagne">
              <ShieldAlert className="h-7 w-7" />
              <h1 className="font-display text-2xl font-extrabold text-ink">
                {t("invite.invalidTitle")}
              </h1>
            </div>
            <p className="mt-3 text-sm text-ink-muted">{t("invite.invalidBody")}</p>
            <p className="mt-4 font-mono text-xs text-ink-muted">/invite/{token}</p>
          </div>
        ) : (
          <div className="executive-card overflow-hidden p-0">
            {/* Header */}
            <div className="border-b border-line bg-surface-muted/60 px-6 py-5">
              <p className="font-mono text-[0.66rem] uppercase tracking-[0.2em] text-emerald-trust">
                {t("invite.eyebrow")}
              </p>
              <div className="mt-2 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-soft text-champagne">
                  <LinkInviteIcon size={22} />
                </span>
                <h1 className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink sm:text-2xl">
                  {step === "success" ? t("invite.successTitle") : t("invite.title")}
                </h1>
              </div>
              <p className="mt-2 text-sm text-ink-muted">
                {step === "success" ? t("invite.successBody") : t("invite.subtitle")}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full border border-line bg-surface px-3 py-1 font-semibold text-ink">
                  {t("invite.ownerLabel")}: <strong className="text-emerald-trust">{invite.owner_name}</strong>
                </span>
                <span className="rounded-full border border-champagne/40 bg-gold-soft/50 px-3 py-1 font-mono font-semibold text-champagne">
                  inzutrust.rw/invite/{invite.token}
                </span>
              </div>
            </div>

            {step === "success" ? (
              <div className="p-6">
                <div className="rounded-2xl border border-emerald-trust/40 bg-accent-soft/40 p-6 text-center">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-trust text-white">
                    <CheckCircle2 className="h-7 w-7" />
                  </span>
                  <h2 className="mt-4 font-display text-xl font-bold text-ink">
                    {t("invite.successTitle")}
                  </h2>
                  <p className="mt-2 text-sm text-ink-muted">{t("invite.successBody")}</p>
                  <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-xs font-semibold text-ink">
                    <VerifiedSealIcon size={16} />
                    {t("invite.registeredUnder")}: {invite.owner_name} · {invite.unit}
                  </p>
                </div>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <Link
                    href="/owner"
                    className="inline-flex items-center gap-2 rounded-xl bg-obsidian px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
                  >
                    <LinkInviteIcon size={16} />
                    {t("invite.goToOwner")}
                  </Link>
                  <Link
                    href="/tenant"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0B7F75]"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                    {t("invite.goToPassport")}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="p-6">
                {/* Step indicator */}
                <div className="mb-6 flex flex-wrap items-center gap-2 font-mono text-[0.68rem] font-semibold">
                  {(["details", "otp", "consent"] as const).map((s, index) => {
                    const active = step === s;
                    const done =
                      (s === "details" && step !== "details") ||
                      (s === "otp" && step === "consent");
                    return (
                      <span
                        key={s}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
                          active
                            ? "bg-emerald-trust text-white"
                            : done
                              ? "bg-accent-soft text-emerald-trust"
                              : "bg-surface-muted text-ink-muted"
                        }`}
                      >
                        {done ? <Check className="h-3 w-3" /> : index + 1}
                        {s.toUpperCase()}
                      </span>
                    );
                  })}
                </div>

                {step === "details" && (
                  <div>
                    <div className="rounded-2xl border border-line bg-canvas p-5">
                      <p className="text-xs font-semibold text-ink-muted">
                        {t("invite.landlordNote")}
                      </p>
                      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                        {[
                          [t("owner.tenantName"), invite.tenant_name, false],
                          [t("owner.nationalId16"), invite.national_id, true],
                          [t("owner.phone"), invite.phone, false],
                          [t("invite.unitLabel"), invite.unit, true],
                          [t("invite.rentLabel"), formatRwf(invite.monthly_rent_rwf), true],
                          [t("invite.ownerLabel"), invite.owner_name, false],
                        ].map(([label, value, mono]) => (
                          <div key={String(label)}>
                            <dt className="text-xs text-ink-muted">{String(label)}</dt>
                            <dd
                              className={`mt-0.5 text-sm font-bold ${mono ? "font-mono text-ink" : "text-ink"}`}
                            >
                              {String(value)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>

                    <label className="mt-5 flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm text-ink">
                      <input
                        type="checkbox"
                        checked={accurate}
                        onChange={(e) => setAccurate(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[#0D9488]"
                      />
                      <span className="font-medium">{t("invite.detailsAccurate")}</span>
                    </label>
                    {!accurate && (
                      <p className="mt-2 text-xs text-champagne">{t("invite.confirmError")}</p>
                    )}

                    <div className="mt-5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!accurate}
                        onClick={() => setStep("otp")}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-trust px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
                      >
                        {t("invite.continueOtp")}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setUssdOpen(true)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-champagne/60 bg-gold-soft/50 px-4 py-3 text-xs font-semibold text-ink hover:border-champagne"
                      >
                        <UssdPhoneIcon size={18} />
                        {t("invite.ussdButton")}
                      </button>
                    </div>
                    <p className="mt-3 text-xs text-ink-muted">{t("invite.ussdTitle")}</p>
                  </div>
                )}

                {step === "otp" && (
                  <form onSubmit={verifyOtp}>
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
                        <ConsentKeyIcon size={22} />
                      </span>
                      <div>
                        <h2 className="font-display text-lg font-bold text-ink">
                          {t("invite.otpTitle")}
                        </h2>
                        <p className="text-xs text-ink-muted">
                          {t("invite.otpDesc")} {invite.phone}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 rounded-xl border border-champagne/40 bg-gold-soft/40 px-4 py-3 font-mono text-xs font-semibold text-champagne">
                      {t("invite.otpDemoHint")} <strong className="text-base">{otpCode}</strong>
                    </div>

                    <label className="mt-5 block">
                      <span className="text-xs font-semibold text-ink-muted">
                        {t("invite.otpLabel")}
                      </span>
                      <input
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="••••••"
                        className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.4em] text-ink outline-none focus:border-emerald-trust"
                      />
                    </label>
                    {otpError && (
                      <p role="alert" className="mt-2 text-xs font-semibold text-champagne">
                        {otpError}
                      </p>
                    )}
                    {otpNotice && (
                      <p className="mt-2 text-xs font-semibold text-emerald-trust">{otpNotice}</p>
                    )}

                    <div className="mt-5 flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-trust px-4 py-3 text-sm font-bold text-white hover:bg-[#0B7F75]"
                      >
                        <Check className="h-4 w-4" />
                        {t("invite.verifyOtp")}
                      </button>
                      <button
                        type="button"
                        onClick={resendOtp}
                        className="rounded-xl border border-line bg-surface px-4 py-3 text-xs font-semibold text-ink hover:border-emerald-trust/60"
                      >
                        {t("invite.resendOtp")}
                      </button>
                    </div>
                  </form>
                )}

                {step === "consent" && (
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
                        <Lock className="h-5 w-5" />
                      </span>
                      <h2 className="font-display text-lg font-bold text-ink">
                        {t("invite.consentTitle")}
                      </h2>
                    </div>
                    <div className="mt-4 rounded-xl border border-line bg-canvas p-4 text-sm leading-relaxed text-ink-muted">
                      <p className="font-bold text-ink">{t("kyc.lawTitle")}</p>
                      <p className="mt-1.5">{t("kyc.lawBody")}</p>
                    </div>
                    <div className="mt-4 space-y-2.5">
                      {(["kyc.consent1", "kyc.consent2", "kyc.consent3"] as const).map(
                        (key, index) => (
                          <label
                            key={key}
                            className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3.5 text-sm text-ink"
                          >
                            <input
                              type="checkbox"
                              checked={consents[index]}
                              onChange={(e) =>
                                setConsents((prev) =>
                                  prev.map((v, i) => (i === index ? e.target.checked : v)),
                                )
                              }
                              className="mt-0.5 h-4 w-4 accent-[#0D9488]"
                            />
                            <span>{t(key)}</span>
                          </label>
                        ),
                      )}
                    </div>
                    {consentError && (
                      <p role="alert" className="mt-2 text-xs font-semibold text-champagne">
                        {consentError}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (consents.some((v) => !v)) {
                          setConsentError(t("kyc.consentRequired"));
                          return;
                        }
                        setConsentError("");
                        registerInvite(otpCode);
                      }}
                      className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-trust px-4 py-3 text-sm font-bold text-white hover:bg-[#0B7F75]"
                    >
                      <VerifiedSealIcon size={18} />
                      {t("invite.complete")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <UssdSimulator
        open={ussdOpen}
        onClose={() => setUssdOpen(false)}
        mode="register"
        invite={invite}
        totalRwf={invite?.monthly_rent_rwf ?? 450000}
        onRegisterConfirmed={() => registerInvite(invite?.otp_code)}
      />
    </div>
  );
}
