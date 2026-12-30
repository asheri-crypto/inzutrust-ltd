"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Globe, Lock, ShieldCheck } from "lucide-react";
import { ImigongoWatermark } from "@/components/ImigongoWatermark";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { useAppContext } from "@/context/AppContext";
import { apiFetch, sessionFromUser, writeSession, type Session } from "@/lib/auth";
import { localizeServerError } from "@/lib/server-error-i18n";

type Lang = "kiny" | "eng";
const LANG_STORAGE = "inzutrust:adminLang";

const COPY = {
  kiny: {
    eyebrow: "UBUYOBOZI BUKURU · INZUTRUST LTD",
    welcome: "Ipaji ry'Umuyobozi w'Urubuga",
    welcomeDesc: "Imibare yose y'urubuga, abakoresha, umutungo, ubukode n'amanota y'ubwizerwe — byose bigera kuri The-admin mu gihe nyacyo.",
    privateBadge: "KONTI Y'UBUYOBOZI · THE-ADMIN",
    title: "Injira nka The-admin",
    subtitle: "Andika izina ry'ubukoresha n'ijambo ry'ibanga kugira ngo ubone ipaji y'ubuyobozi bukuru.",
    switchLabel: "Ururimi",
    usernameLabel: "Izina ry'ubukoresha",
    usernamePlaceholder: "The-admin",
    passwordLabel: "Ijambo ry'ibanga",
    passwordPlaceholder: "Andika ijambo ry'ibanga",
    show: "Erekana",
    hide: "Hisha",
    signIn: "Injira mu Cyicaro cy'Ubuyobozi",
    verifying: "Genzura…",
    foreverTitle: "Uzamara usinjiwe kugeza usohotse",
    foreverBody: "Nta kode y'ubwemezi cyangwa igihe cyo kurangira. Uzamara winjira kugeza ukande « Sohoka ».",
    liveTitle: "Amakuru mabyo mu gihe nyacyo",
    liveBody: "Imibare ivugururwa buri masegonda 15 ituruka muri Supabase, nta makuru y'ikinyoma.",
    backGateway: "Ipaji ry'INZUTRUST LTD",
  },
  eng: {
    eyebrow: "EXECUTIVE ADMIN · INZUTRUST LTD",
    welcome: "Administrator Sign In",
    welcomeDesc: "Live platform metrics, users, properties, rent volume and trust scores — delivered to The-admin in real time.",
    privateBadge: "ADMINISTRATOR ACCOUNT · THE-ADMIN",
    title: "Sign in as The-admin",
    subtitle: "Enter your administrator username and password to open the Executive Admin Portal.",
    switchLabel: "Language",
    usernameLabel: "Username",
    usernamePlaceholder: "The-admin",
    passwordLabel: "Password",
    passwordPlaceholder: "Enter your password",
    show: "Show",
    hide: "Hide",
    signIn: "Enter Executive Admin Portal",
    verifying: "Signing in…",
    foreverTitle: "Stay signed in until you log out",
    foreverBody: "No verification code and no expiry. Your session stays active until you click Sign out.",
    liveTitle: "Real-time live data",
    liveBody: "Metrics auto-refresh every 15 seconds directly from Supabase — no fabricated numbers.",
    backGateway: "INZUTRUST LTD Gateway",
  },
} as const;

export function AdminLoginFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refresh } = useAppContext();
  const rawNext = searchParams.get("next") ?? "";
  const safeNext = rawNext.startsWith("/admin") && !rawNext.startsWith("//") ? rawNext : "/admin";

  const [lang, setLang] = useState<Lang>("kiny");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        session: { token: string; expiresAt: string };
        user: Parameters<typeof sessionFromUser>[0];
      }>("/api/auth/admin-login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      const session: Session = sessionFromUser(res.user, res.session.token, res.session.expiresAt);
      writeSession(session);
      refresh();
      router.push(safeNext);
    } catch (e) {
      setError(localizeServerError(e instanceof Error ? e.message : "Sign-in failed.", lang));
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
          <span className="rounded-full border border-[#0D9488]/40 bg-[#0D9488]/15 px-3 py-1 font-mono text-[0.6rem] font-semibold uppercase tracking-[0.18em] text-emerald-300">
            {c.privateBadge}
          </span>
        </div>

        <div className="relative z-10 my-10 flex flex-1 flex-col justify-center lg:my-12">
          <span className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-[#D97706]/40 bg-[#D97706]/15 px-3 py-1 text-xs font-semibold text-[#FCD34D]">
            <ShieldCheck className="h-4 w-4" />
            {c.eyebrow}
          </span>
          <h1 className="font-display text-3xl font-extrabold leading-tight tracking-[-0.03em] sm:text-4xl">
            {c.welcome}
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">{c.welcomeDesc}</p>

          <div className="mt-8 grid gap-3">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FCD34D]">
                <Lock className="h-4 w-4" />
                {c.foreverTitle}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{c.foreverBody}</p>
            </div>
            <div className="rounded-xl border border-[#0D9488]/30 bg-[#0D9488]/10 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">{c.liveTitle}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{c.liveBody}</p>
            </div>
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
            {c.backGateway}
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
            <ShieldCheck className="h-3.5 w-3.5" />
            {c.privateBadge}
          </span>
          <h2 className="mt-3 font-display text-2xl font-extrabold tracking-[-0.02em] text-[#0F172A] sm:text-3xl">{c.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{c.subtitle}</p>

          {error && (
            <div role="alert" className="mt-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={(e) => void submit(e)} className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
            <div>
              <label htmlFor="admin-username" className={labelClass}>{c.usernameLabel}</label>
              <input
                id="admin-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={c.usernamePlaceholder}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="admin-password" className={labelClass}>{c.passwordLabel}</label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={c.passwordPlaceholder}
                  className={`${inputClass} pr-20`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-lg px-2 py-1 text-[0.68rem] font-semibold text-slate-500 hover:text-[#0D9488]"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showPassword ? c.hide : c.show}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0B7F75] disabled:opacity-60"
            >
              {busy ? c.verifying : c.signIn}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        <footer className="text-[0.72rem] leading-relaxed text-slate-400">
          INZUTRUST LTD · Kigali, Rwanda · Law N° 058/2021
        </footer>
      </section>
    </div>
  );
}
