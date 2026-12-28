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
  const { t, theme, toggleTheme, login, register, error: contextError } = useAppContext();
  const initialMode = searchParams.get("mode") === "register" ? "register" : "login";
  const initialRole = searchParams.get("role") === "owner" ? "owner" : "tenant";

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [role, setRole] = useState<"tenant" | "owner">(initialRole);
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [tin, setTin] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFormError(null);
    setSuccess(null);
    if (mode === "login") {
      const err = await login(phone);
      setBusy(false);
      if (err) { setFormError(err); return; }
      const target = role === "owner" ? "/owner" : "/tenant";
      router.push(target);
      return;
    }

    const err = await register({
      full_name: fullName,
      phone,
      national_id: nationalId,
      tin_number: tin,
      email,
      role,
      consent,
    });
    setBusy(false);
    if (err) { setFormError(err); return; }
    setSuccess(role === "owner" ? t("auth.ownerCreated") : t("auth.tenantCreated"));
    router.push(getDefaultHref(role));
  };

  const switchMode = (next: "login" | "register") => {
    setMode(next);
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
          {mode === "login" ? t("auth.login") : t("auth.register")}
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          {mode === "login" ? t("auth.loginHint") : t("auth.registerHint")}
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

          {(formError || contextError) && (
            <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
              {formError ?? contextError}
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
            {busy ? t("common.loading") : mode === "login" ? t("auth.loginCta") : t("auth.registerCta")}
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
            <button type="button" onClick={() => switchMode(mode === "login" ? "register" : "login")} className="font-semibold text-emerald-trust underline">
              {mode === "login" ? t("auth.noAccount") : t("auth.hasAccount")}
            </button>
            <Link href="/bank" className="font-semibold text-champagne underline">
              {t("nav.verifyApplicant")} →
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
