"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, QrCode, Search, ShieldCheck } from "lucide-react";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";

export default function VerifyLookupPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError("Enter a verification code (e.g. INZ-123456, LS-123456, PSP-…, BIC-…, FEE-…, RPT-… or 6-digit passport code).");
      return;
    }
    router.push(`/verify/${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-ink-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to INZUTRUST
          </Link>
          <InzuTrustLogo size="sm" />
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-trust/40 bg-accent-soft/50 px-3 py-1 text-xs font-semibold text-emerald-trust">
          <ShieldCheck className="h-3.5 w-3.5" /> Public Live Registry Verification
        </span>
        <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Verify any INZUTRUST document</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Every receipt, lease, screening report, bank certificate, fee statement and Trust Passport QR resolves live against our Supabase database. Pending payments are clearly distinguished from verified ones.
        </p>

        <form onSubmit={submit} className="executive-card mt-6 space-y-4 p-6">
          <label htmlFor="verify-code" className="block text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Verification code or 6-digit Trust Code
          </label>
          <div className="flex items-center gap-2 rounded-xl border border-line bg-canvas px-3.5 py-3 focus-within:border-emerald-trust">
            <Search className="h-4 w-4 shrink-0 text-ink-muted" />
            <input
              id="verify-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="INZ-123456 / LS-123456 / 481920"
              className="w-full bg-transparent font-mono text-sm text-ink outline-none"
            />
          </div>
          {error && <p className="text-xs text-red-500">{error}</p>}
          <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-trust px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B7F75]">
            <QrCode className="h-4 w-4" /> Check authenticity
          </button>
        </form>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 text-xs text-ink-muted">
          {[
            ["INZ-XXXXXX", "Rent payment receipt (shows VERIFIED vs PENDING)"],
            ["LS-XXXXXX", "Digital lease agreement & signatures"],
            ["PSP-XXXXXXXX", "Notarized tenant screening report"],
            ["BIC-XXXXXXXX", "Bank loan integrity certificate"],
            ["FEE-XXXXXX", "Itemized platform fee statement"],
            ["6-digit code", "Public Trust Passport (score /100, no NID)"],
          ].map(([prefix, label]) => (
            <div key={prefix} className="rounded-xl border border-line bg-surface p-3">
              <p className="font-mono font-bold text-ink">{prefix}</p>
              <p className="mt-1">{label}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
