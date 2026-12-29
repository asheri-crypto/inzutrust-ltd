"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Globe, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { ImigongoWatermark } from "@/components/ImigongoWatermark";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { useAppContext } from "@/context/AppContext";
import { apiFetch, sessionFromUser, writeSession, type Session } from "@/lib/auth";
import { localizeServerError } from "@/lib/server-error-i18n";

type Lang = "kiny" | "eng";
const LANG_STORAGE = "inzutrust:adminLang";

const COPY = {
  kiny: {
    eyebrow: "UBUBASHA BW'UBUYOBOZI BUKURU · INZUTRUST LTD",
    welcome: "Ikigo cy'Ubuyobozi Bukuru",
    welcomeDesc: "Iterambere ry'urubuga, imibare y'isoko n'amanota y'ubwizerwe bya Kigali — byose bigenzurwa n'Umuyobozi Mukuru.",
    privateBadge: "IPaji YIHARIYE Y'UMUYOBOZI MUKURU",
    title: "Injira ku Cyicaro cy'Ubuyobozi",
    subtitle: "Koresha indangamuntu yawe yihariye n'ijambo ry'ibanga, hanyuma wemeze na kode y'ibare 6 yoherejwe kuri telefoni yawe.",
    switchLabel: "Ururimi",
    step1: "Intambwe ya 1 · Indangamuntu",
    step2: "Intambwe ya 2 · Kode y'ubwemezi",
    loginIdLabel: "Indangamuntu y'Ubuyobozi",
    loginIdPlaceholder: "INZ-BOSS-001",
    passphraseLabel: "Ijambo ry'ibanga ryihariye",
    passphrasePlaceholder: "Andika ijambo ry'ibanga ryawe",
    show: "Erekana",
    hide: "Hisha",
    continue: "Komeza ku kode y'ubwemezi",
    verifying: "Genzura…",
    otpLabel: "Kode y'ubwemezi y'ibare 6",
    otpHint: "Twahereje kode kuri",
    signIn: "Emeza winjire mu Cyicaro",
    changeCredentials: "← Hindura indangamuntu",
    resend: "Ohereza kode nanone",
    sandboxTitle: "UBURYO BWA SANDBOX BWA OTP — SMS NTIRISHYIRWAHO",
    sandboxHint: "Koresha kode igaragara kugira ngo urangize kwinjira.",
    securityTitle: "Iyi paji ni iy'Umuyobozi Mukuru gusa",
    securityBody: "Konti ya +250 788 000 001 niyo yonyine ishobora kwinjira hano. Abapangayi, ba nyir'inzu n'abandi bakoresha ipaji rusange.",
    gatewayLink: "Subira ku itangira",
    backGateway: "Ipaji ry'INZUTRUST LTD",
  },
  eng: {
    eyebrow: "EXECUTIVE ACCESS · INZUTRUST LTD",
    welcome: "Executive Command Center",
    welcomeDesc: "Platform intelligence, Kigali market metrics and verified rental trust — reserved for the Managing Director.",
    privateBadge: "PRIVATE MANAGING DIRECTOR ACCESS",
    title: "Executive Admin Sign In",
    subtitle: "Enter your personal executive ID and passphrase, then confirm the 6-digit code sent to your phone.",
    switchLabel: "Language",
    step1: "Step 1 · Personal credentials",
    step2: "Step 2 · Verification code",
    loginIdLabel: "Executive ID",
    loginIdPlaceholder: "INZ-BOSS-001",
    passphraseLabel: "Personal Passphrase",
    passphrasePlaceholder: "Enter your personal passphrase",
    show: "Show",
    hide: "Hide",
    continue: "Continue to verification",
    verifying: "Verifying…",
    otpLabel: "6-digit verification code",
    otpHint: "Code sent to",
    signIn: "Verify & enter Executive Portal",
    changeCredentials: "← Change credentials",
    resend: "Resend code",
    sandboxTitle: "SANDBOX OTP MODE — SMS NOT CONFIGURED",
    sandboxHint: "Use the displayed code to complete sign-in.",
    securityTitle: "Managing Director only",
    securityBody: "Only the +250 788 000 001 executive account can sign in here. Tenants, landlords and other roles use the main gateway.",
    gatewayLink: "Back to gateway",
    backGateway: "INZUTRUST LTD Gateway",
  },
} as const;

export function BossLoginFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refresh } = useAppContext();
  const rawNext = searchParams.get("next") ?? "";
  const safeNext = rawNext.startsWith("/admin") && !rawNext.startsWith("//") ? rawNext : "/admin";

  const [lang, setLang] = useState<Lang>("kiny");
  const [step, setStep] = useState<"passphrase" | "otp">("passphrase");
  const [loginId, setLoginId] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState("");
  const [otpPhone, setOtpPhone] = useState("+250 788 000 001");
  const [sandbox, setSandbox] = useState(false);
  const [devCode, setDevCode] = useState<string | undefined>(undefined);
  const [sandboxMessage, setSandboxMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const stored = window.localStorage.getItem(LANG_STORAGE);
        if (stored === "kiny" || stored === "eng") setLang(stored);
      } catch {
        // storage unavailable
      }
    });
    return () => { active = false; };
  }, []);

  const setLanguage = (next: Lang) => {
    setLang(next);
    try { window.localStorage.setItem(LANG_STORAGE, next); } catch { /* ignore */ }
  };

  const c = COPY[lang];
  const inputClass =
    "w-full rounded-xl border border-[#0F172A]/15 bg-white px-4 py-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20";
  const labelClass = "mb-1.5 block text-[0.7rem] font-bold uppercase tracking-wider text-slate-500";

  const submitPassphrase = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        challenge: string;
        phone: string;
        sandbox: boolean;
        devCode?: string;
        message: string;
      }>("/api/auth/boss-login", {
        method: "POST",
        body: JSON.stringify({ step: "passphrase", login_id: loginId, passphrase }),
      });
      setChallenge(res.challenge);
      setOtpPhone(res.phone);
      setSandbox(Boolean(res.sandbox));
      setDevCode(res.devCode);
      setSandboxMessage(res.message);
      setCode(res.devCode ?? "");
      setStep("otp");
    } catch (e) {
      setError(localizeServerError(e instanceof Error ? e.message : "Sign-in failed.", lang));
    } finally {
      setBusy(false);
    }
  };

  const submitOtp = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        session: { token: string; expiresAt: string };
        user: Parameters<typeof sessionFromUser>[0];
      }>("/api/auth/boss-login", {
        method: "POST",
        body: JSON.stringify({ step: "otp", challenge, code }),
      });
      const session: Session = sessionFromUser(res.user, res.session.token, res.session.expiresAt);
      writeSession(session);
      refresh();
      router.push(safeNext);
    } catch (e) {
      setError(localizeServerError(e instanceof Error ? e.message : "Verification failed.", lang));
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        challenge: string;
        phone: string;
        sandbox: boolean;
        devCode?: string;
        message: string;
      }>("/api/auth/boss-login", {
        method: "POST",
        body: JSON.stringify({ step: "passphrase", login_id: loginId, passphrase }),
      });
      setChallenge(res.challenge);
      setSandbox(Boolean(res.sandbox));
      setDevCode(res.devCode);
      setSandboxMessage(res.message);
      setCode(res.devCode ?? "");
    } catch (e) {
      setError(localizeServerError(e instanceof Error ? e.message : "Could not resend code.", lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A] lg:flex-row">
      <section className="relative flex flex-col overflow-hidden bg-[#0F172A] px-6 py-8 text-[#F8FAFC] sm:px-10 lg:min-h-screen lg:w-[46%] lg:flex-none lg:px-12 lg:py-10">
        <ImigongoWatermark className="absolute -bottom-16 -left-20 h-80 w-80 text-[#D97706] opacity-30 lg:h-[26rem] lg:w-[26rem]" />
        <div className="decorative pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#0D9488]/15 blur-3xl" aria-hidden="true" />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <InzuTrustLogo tone="light" size="sm" />
          <span className="rounded-full border border-[#D97706]/40 bg-[#D97706]/15 px-3 py-1 font-mono text-[0.6rem] font-semibold uppercase tracking-[0.18em] text-[#FCD34D]">
            {c.privateBadge}
          </span>
        </div>

        <div className="relative z-10 my-10 flex flex-1 flex-col justify-center lg:my-12">
          <span className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-[#0D9488]/40 bg-[#0D9488]/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            {c.eyebrow}
          </span>
          <h1 className="font-display text-3xl font-extrabold leading-tight tracking-[-0.03em] sm:text-4xl">
            {c.welcome}
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">{c.welcomeDesc}</p>

          <div className="mt-10 rounded-2xl border border-white/10 bg-white/5 p-5">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FCD34D]">
              <Lock className="h-4 w-4" />
              {c.securityTitle}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{c.securityBody}</p>
          </div>
        </div>

        <Link href="/" className="relative z-10 inline-flex w-fit items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" />
          {c.backGateway}
        </Link>
      </section>

      <section className="flex flex-1 flex-col px-5 py-6 sm:px-10 lg:px-12 lg:py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0D9488] lg:hidden">
            <ArrowLeft className="h-3.5 w-3.5" />
            {c.gatewayLink}
          </Link>
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
            <Globe className="ml-1.5 h-3.5 w-3.5 text-[#0D9488]" />
            <span className="px-1 text-[0.65rem] font-semibold uppercase tracking-wider text-slate-500">{c.switchLabel}</span>
            {(["kiny", "eng"] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLanguage(code)}
                aria-pressed={lang === code}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  lang === code ? "bg-[#0D9488] text-white" : "text-slate-500 hover:bg-slate-100"
                }`}
              >
                {code === "kiny" ? "KIN" : "ENG"}
              </button>
            ))}
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8 lg:py-10">
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-[#0D9488]/10 px-3 py-1 font-mono text-[0.65rem] font-bold uppercase tracking-wider text-[#0D9488]">
            <KeyRound className="h-3.5 w-3.5" />
            {step === "passphrase" ? c.step1 : c.step2}
          </span>
          <h2 className="mt-3 font-display text-2xl font-extrabold tracking-[-0.02em] text-[#0F172A] sm:text-3xl">
            {c.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{c.subtitle}</p>

          {error && (
            <div role="alert" className="mt-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          {step === "passphrase" ? (
            <form onSubmit={(e) => void submitPassphrase(e)} className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
              <div>
                <label htmlFor="boss-id" className={labelClass}>{c.loginIdLabel}</label>
                <input
                  id="boss-id"
                  type="text"
                  autoComplete="username"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder={c.loginIdPlaceholder}
                  className={`${inputClass} font-mono uppercase tracking-wider`}
                />
              </div>
              <div>
                <label htmlFor="boss-passphrase" className={labelClass}>{c.passphraseLabel}</label>
                <div className="relative">
                  <input
                    id="boss-passphrase"
                    type={showPassphrase ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder={c.passphrasePlaceholder}
                    className={`${inputClass} pr-20`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassphrase((v) => !v)}
                    className="absolute right-2 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-lg px-2 py-1 text-[0.68rem] font-semibold text-slate-500 hover:text-[#0D9488]"
                  >
                    {showPassphrase ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showPassphrase ? c.hide : c.show}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0B7F75] disabled:opacity-60"
              >
                {busy ? c.verifying : c.continue}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void submitOtp(e)} className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
              {sandbox && (
                <div className="rounded-xl border border-amber-400/60 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
                  <p className="font-bold uppercase tracking-wider">{c.sandboxTitle}</p>
                  <p className="mt-1">{localizeServerError(sandboxMessage ?? "", lang) || c.sandboxHint}</p>
                  {devCode && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <span className="rounded-lg bg-white px-3 py-2 font-mono text-xl font-bold tracking-[0.3em] text-[#0F172A] ring-1 ring-amber-400/60">
                        {devCode}
                      </span>
                      <span className="text-[0.7rem] text-amber-800">{c.sandboxHint}</span>
                    </div>
                  )}
                </div>
              )}
              <div>
                <label htmlFor="boss-otp" className={labelClass}>{c.otpLabel}</label>
                <input
                  id="boss-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className={`${inputClass} text-center font-mono text-2xl tracking-[0.4em]`}
                />
                <p className="mt-2 text-xs text-slate-500">{c.otpHint} <span className="font-mono font-semibold text-[#0F172A]">{otpPhone}</span></p>
              </div>
              <button
                type="submit"
                disabled={busy || code.length !== 6}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0B7F75] disabled:opacity-60"
              >
                {busy ? c.verifying : c.signIn}
                <ArrowRight className="h-4 w-4" />
              </button>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => { setStep("passphrase"); setError(null); setCode(""); }}
                  className="font-semibold text-slate-500 hover:text-[#0F172A]"
                >
                  {c.changeCredentials}
                </button>
                <button type="button" disabled={busy} onClick={() => void resendCode()} className="font-semibold text-[#0D9488] hover:underline">
                  {c.resend}
                </button>
              </div>
            </form>
          )}
        </div>

        <footer className="text-[0.72rem] leading-relaxed text-slate-400">
          INZUTRUST LTD · Kigali, Rwanda · Law N° 058/2021
        </footer>
      </section>
    </div>
  );
}
