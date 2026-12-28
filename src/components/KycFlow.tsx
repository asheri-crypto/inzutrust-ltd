"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Lock, Moon, Sun } from "lucide-react";
import { ConsentKeyIcon, VerifiedSealIcon } from "@/components/Icons";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { LanguagePills } from "@/components/LanguagePills";
import { useAppContext } from "@/context/AppContext";
import { getDefaultHref } from "@/lib/navigation";

export function KycFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, theme, toggleTheme, requestOtp, verifyOtp, register } = useAppContext();
  const initialMode = searchParams.get("mode") === "register" ? "register" : "login";
  const initialRole = searchParams.get("role") === "owner" ? "owner" : "tenant";
  const rawNext = searchParams.get("next") ?? "";
  const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : null;

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [step, setStep] = useState<"details" | "otp">("details");
  const [role, setRole] = useState<"tenant" | "owner">(initialRole);
  const [phone, setPhone] = useState("");
  const [otpPhone, setOtpPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [sandboxInfo, setSandboxInfo] = useState<{ sandbox: boolean; devCode?: string; message: string } | null>(null);
  const [fullName, setFullName] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [tin, setTin] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const finishLogin = async (targetPhone: string, code: string) => {
    const res = await verifyOtp(targetPhone, code);
    if (res.error || !res.role) {
      setFormError(res.error ?? "Verification failed.");
      return;
    }
    setSuccess("Phone verified. Opening your dashboard…");
    router.push(safeNext ?? getDefaultHref(res.role));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFormError(null);
    setSuccess(null);

    if (step === "otp") {
      await finishLogin(otpPhone || phone, otp);
      setBusy(false);
      return;
    }

    if (mode === "login") {
      const res = await requestOtp(phone);
      setBusy(false);
      if (res.error) { setFormError(res.error); return; }
      const normalizedPhone = res.phone || phone;
      setOtpPhone(normalizedPhone);
      setOtp(res.devCode ?? "");
      setSandboxInfo({ sandbox: Boolean(res.sandbox), devCode: res.devCode, message: res.message ?? "" });
      setStep("otp");
      return;
    }

    const res = await register({
      full_name: fullName,
      phone,
      national_id: nationalId,
      tin_number: tin,
      email,
      role,
      consent,
    });
    setBusy(false);
    if (res.error) { setFormError(res.error); return; }
    setOtpPhone(res.phone || phone);
    setOtp(res.devCode ?? "");
    setSandboxInfo({ sandbox: Boolean(res.sandbox), devCode: res.devCode, message: res.message ?? "" });
    setSuccess(res.message || "Account created. Verify your phone to sign in.");
    setStep("otp");
  };

  const resendCode = async () => {
    setBusy(true);
    setFormError(null);
    const res = await requestOtp(otpPhone || phone);
    setBusy(false);
    if (res.error) { setFormError(res.error); return; }
    setOtp(res.devCode ?? "");
    setSandboxInfo({ sandbox: Boolean(res.sandbox), devCode: res.devCode, message: res.message ?? "" });
  };

  const switchMode = (next: "login" | "register") => {
    setMode(next);
    setStep("details");
    setOtp("");
    setSandboxInfo(null);
    setFormError(null);
    setSuccess(null);
  };

  const inputClass =
    "w-full rounded-xl border border-line bg-canvas px-4 py-3 text-sm text-ink placeholder:text-ink-muted/60 focus:border-emerald-trust focus:outline-none";
  const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted";

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label={t("shell.returnGateway")}>
              <InzuTrustLogo size="sm" />
            </Link>
            <Link href="/" className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink">
              <ArrowLeft className="h-3.5 w-3.5" />
              {t("shell.returnGateway")}
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <LanguagePills compact />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t("prefs.theme")}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-ink"
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-champagne" /> : <Moon className="h-4 w-4 text-obsidian" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-8 pb-20 sm:px-6 lg:px-8">
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-trust/30 bg-accent-soft/60 px-3 py-1 text-xs font-semibold text-emerald-trust">
          <VerifiedSealIcon size={15} />
          {t("gateway.eyebrow")}
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
          {step === "otp" ? "Verify your phone number" : mode === "login" ? t("auth.login") : t("auth.register")}
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          {step === "otp"
            ? `Enter the 6-digit SMS verification code sent to ${otpPhone}. Codes expire in 10 minutes.`
            : mode === "login"
              ? "Secure sign-in with a one-time 6-digit verification code (OTP) sent to your registered Rwandan phone number."
              : t("auth.registerHint")}
        </p>

        <div className="mt-6 flex gap-2 rounded-xl border border-line bg-surface-muted/60 p-1.5">
          <button
            type="button"
            onClick={() => switchMode("login")}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold ${
              mode === "login" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"
            }`}
          >
            {t("auth.login")}
          </button>
          <button
            type="button"
            onClick={() => switchMode("register")}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold ${
              mode === "register" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"
            }`}
          >
            {t("auth.register")}
          </button>
        </div>

        <form onSubmit={(e) => void submit(e)} className="executive-card mt-5 space-y-4 p-6 sm:p-8">
          {step === "otp" ? (
            <>
              {sandboxInfo?.sandbox && (
                <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                  <p className="font-bold uppercase tracking-wider">Sandbox OTP mode — SMS gateway not configured</p>
                  <p className="mt-1.5">{sandboxInfo.message}</p>
                  {sandboxInfo.devCode && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <span className="rounded-lg bg-surface px-3 py-2 font-mono text-xl font-bold tracking-[0.3em] text-ink ring-1 ring-amber-500/40">
                        {sandboxInfo.devCode}
                      </span>
                      <span className="text-[0.7rem] text-ink-muted">Pre-filled below for your demo. Configure AT_*/TWILIO_* env keys to send real SMS.</span>
                    </div>
                  )}
                </div>
              )}
              <div>
                <label htmlFor="auth-otp" className={labelClass}>6-digit verification code</label>
                <input
                  id="auth-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className={`${inputClass} text-center font-mono text-2xl tracking-[0.4em]`}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => { setStep("details"); setOtp(""); setFormError(null); setSuccess(null); }}
                  className="font-semibold text-ink-muted underline"
                >
                  ← Change phone number
                </button>
                <button type="button" disabled={busy} onClick={() => void resendCode()} className="font-semibold text-emerald-trust underline">
                  Resend code
                </button>
              </div>
            </>
          ) : (
            <>
              {mode === "register" && (
                <div>
                  <span className={labelClass}>{t("auth.role")}</span>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(["tenant", "owner"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setRole(option)}
                        className={`rounded-xl border px-3 py-2.5 text-sm font-semibold ${
                          role === option
                            ? "border-emerald-trust bg-accent-soft/60 text-emerald-trust"
                            : "border-line bg-surface text-ink-muted"
                        }`}
                      >
                        {option === "tenant" ? t("gateway.tenantTitle") : t("gateway.ownerTitle")}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-phone" className={labelClass}>{t("auth.phone")}</label>
                <input
                  id="auth-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t("auth.phonePlaceholder")}
                  className={inputClass}
                />
                <p className="mt-1 text-[0.7rem] text-ink-muted">Demo owner account: +250 788 900 909 (Patrick Niyonzima). Use OTP login to access the live dashboard.</p>
              </div>

              {mode === "register" && (
                <>
                  <div>
                    <label htmlFor="auth-name" className={labelClass}>{t("auth.fullName")}</label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="auth-national" className={labelClass}>{t("auth.nationalId")}</label>
                      <input
                        id="auth-national"
                        type="text"
                        inputMode="numeric"
                        maxLength={16}
                        required
                        value={nationalId}
                        onChange={(e) => setNationalId(e.target.value.replace(/\D/g, ""))}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="auth-tin" className={labelClass}>{t("auth.tin")}</label>
                      <input
                        id="auth-tin"
                        type="text"
                        inputMode="numeric"
                        value={tin}
                        onChange={(e) => setTin(e.target.value.replace(/\D/g, ""))}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="auth-email" className={labelClass}>{t("auth.email")}</label>
                    <input
                      id="auth-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <label className="flex items-start gap-3 rounded-xl border border-line bg-surface-muted/50 p-3.5 text-xs leading-relaxed text-ink-muted">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#0D9488]"
                    />
                    <span>{t("auth.consent")}</span>
                  </label>
                </>
              )}
            </>
          )}

          {formError && (
            <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
          {success && (
            <p className="rounded-xl border border-emerald-trust/40 bg-accent-soft/60 px-3.5 py-2.5 text-xs text-emerald-trust">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-trust px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B7F75] disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {busy
              ? t("common.loading")
              : step === "otp"
                ? "Verify code & sign in"
                : mode === "login"
                  ? "Send verification code"
                  : t("auth.registerCta")}
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
            {step !== "otp" ? (
              <button type="button" onClick={() => switchMode(mode === "login" ? "register" : "login")} className="font-semibold text-emerald-trust underline">
                {mode === "login" ? t("auth.noAccount") : t("auth.hasAccount")}
              </button>
            ) : <span />}
            <Link href="/verify" className="font-semibold text-champagne underline">
              Verify a receipt / Trust Code →
            </Link>
          </div>
        </form>

        <div className="mt-6 flex items-start gap-2.5 text-xs text-ink-muted">
          <ConsentKeyIcon size={16} className="mt-0.5 shrink-0 text-emerald-trust" />
          <span>{t("brand.compliance")}</span>
        </div>
      </main>
    </div>
  );
}
