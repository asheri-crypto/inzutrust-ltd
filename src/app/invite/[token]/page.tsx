"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Home, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { ErrorBanner } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { apiFetch } from "@/lib/auth";
import { formatRwf, type LeaseRow } from "@/lib/data";

interface InvitePublicPayload {
  invitation: {
    id: string;
    invite_token: string;
    status: string;
    monthly_rent_rwf: number;
    tenant_full_name: string;
    tenant_phone_masked: string;
    tenant_phone_last3: string;
    tenant_national_id_masked: string;
    owner_invite_code: string;
    created_at: string;
  };
  terms: {
    monthly_rent_rwf: number;
    service_charge_rwf: number;
    deposit_rwf: number;
    due_day_of_month: number;
    grace_period_days: number;
    advance_months: number;
    start_date: string;
    end_date: string;
  };
  unit: { unit_number: string; unit_type: string | null; status: string } | null;
  property: { building_name: string; district: string; sector: string } | null;
  owner: { full_name: string; phone: string };
}

export default function InviteTokenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { session, activeUser, logout, refresh } = useAppContext();
  const [data, setData] = useState<InvitePublicPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [acceptedLease, setAcceptedLease] = useState<LeaseRow | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    void fetch(`/api/invites/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "Invitation not found.");
        if (active) setData(body as InvitePublicPayload);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Could not load invitation.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  const acceptInvite = async () => {
    setAccepting(true);
    setError(null);
    setAuthErrorCode(null);
    try {
      const res = await apiFetch<{ lease: LeaseRow }>(`/api/invites/${encodeURIComponent(token)}/accept`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setAcceptedLease(res.lease);
      refresh();
    } catch (e) {
      const status = (e as { status?: number } | null)?.status ?? null;
      setAuthErrorCode(status);
      setError(e instanceof Error ? e.message : "Could not accept invitation.");
    } finally {
      setAccepting(false);
    }
  };

  const isConfirmed = acceptedLease !== null || data?.invitation.status === "confirmed";
  const nextParam = encodeURIComponent(`/invite/${token}`);

  return (
    <main className="min-h-screen bg-canvas px-4 py-10 text-ink">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="font-display text-lg font-extrabold tracking-tight text-emerald-trust">INZUTRUST</Link>
          <Link href="/verify" className="text-xs font-semibold text-emerald-trust underline">Public verification</Link>
        </div>

        {loading ? (
          <div className="executive-card p-8 text-sm text-ink-muted">Loading secure lease invitation…</div>
        ) : !data ? (
          <div className="executive-card space-y-4 p-8 text-center">
            <h1 className="font-display text-xl font-bold text-ink">Invitation unavailable</h1>
            <p className="text-sm text-ink-muted">{error ?? "This invitation link is invalid or has been withdrawn."}</p>
            <Link href="/" className="inline-flex rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">Back to home</Link>
          </div>
        ) : (
          <div className="space-y-5">
            <section className="executive-card p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-trust">Secure lease invitation</p>
                  <h1 className="mt-1 font-display text-2xl font-extrabold text-ink">
                    {data.property?.building_name ?? "Rental Property"} · Unit {data.unit?.unit_number ?? "—"}
                  </h1>
                  <p className="mt-1 text-sm text-ink-muted">
                    {data.property ? `${data.property.district} · ${data.property.sector}` : ""}
                    {data.unit?.unit_type ? ` · ${data.unit.unit_type}` : ""}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${isConfirmed ? "bg-emerald-trust text-white" : "bg-amber-500 text-obsidian"}`}>
                  {isConfirmed ? "Accepted" : data.invitation.status.replace(/_/g, " ")}
                </span>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
                  <p className="text-ink-muted">Landlord</p>
                  <p className="mt-1 font-display text-base font-bold text-ink">{data.owner.full_name}</p>
                  <p className="mt-0.5 font-mono text-ink-muted">{data.owner.phone}</p>
                  <p className="mt-2 text-[0.65rem] text-ink-muted">Invite code: {data.invitation.owner_invite_code}</p>
                </div>
                <div className="rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
                  <p className="text-ink-muted">Invited tenant</p>
                  <p className="mt-1 font-display text-base font-bold text-ink">{data.invitation.tenant_full_name}</p>
                  <p className="mt-0.5 font-mono text-ink-muted">{data.invitation.tenant_phone_masked}</p>
                  <p className="mt-0.5 font-mono text-ink-muted">NID: {data.invitation.tenant_national_id_masked}</p>
                </div>
              </div>

              <h2 className="mt-6 font-display text-base font-bold text-ink">Lease terms offered</h2>
              <dl className="mt-3 grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface-muted/30 p-4 text-xs sm:grid-cols-3">
                <div><dt className="text-ink-muted">Monthly rent</dt><dd className="mt-1 font-mono text-base font-bold text-emerald-trust">{formatRwf(data.terms.monthly_rent_rwf)}</dd></div>
                <div><dt className="text-ink-muted">Service charge</dt><dd className="mt-1 font-mono font-semibold text-ink">{formatRwf(data.terms.service_charge_rwf)}</dd></div>
                <div><dt className="text-ink-muted">Security deposit</dt><dd className="mt-1 font-mono font-semibold text-ink">{formatRwf(data.terms.deposit_rwf)}</dd></div>
                <div><dt className="text-ink-muted">Rent due day</dt><dd className="mt-1 font-semibold text-ink">Day {data.terms.due_day_of_month} of each month</dd></div>
                <div><dt className="text-ink-muted">Grace period</dt><dd className="mt-1 font-semibold text-ink">{data.terms.grace_period_days} days</dd></div>
                <div><dt className="text-ink-muted">Advance months</dt><dd className="mt-1 font-semibold text-ink">{data.terms.advance_months} month(s)</dd></div>
                <div className="col-span-2"><dt className="text-ink-muted">Lease period</dt><dd className="mt-1 font-semibold text-ink">{data.terms.start_date} → {data.terms.end_date}</dd></div>
                <div><dt className="text-ink-muted">First month + fee</dt><dd className="mt-1 font-mono font-semibold text-ink">{formatRwf((data.terms.monthly_rent_rwf + data.terms.service_charge_rwf) * Math.max(1, data.terms.advance_months) + 2000)}</dd></div>
              </dl>

              <div className="mt-5 rounded-xl border border-emerald-trust/25 bg-accent-soft/30 p-4 text-xs leading-relaxed text-ink-muted">
                <p className="flex items-center gap-2 font-semibold text-emerald-trust"><ShieldCheck className="h-4 w-4" /> How acceptance works</p>
                <p className="mt-1.5">Accepting signs this lease digitally with both parties’ recorded consent and records your security deposit as <strong>Held Active</strong> in escrow tracking. You can download the full PDF lease and verify its QR code on INZUTRUST.</p>
              </div>
            </section>

            <section className="executive-card space-y-4 p-6">
              {error && <ErrorBanner message={error} title={authErrorCode === 403 ? "Account mismatch" : "Action needed"} />}

              {acceptedLease ? (
                <div className="rounded-xl border border-emerald-trust/40 bg-accent-soft/50 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-trust" />
                  <h2 className="mt-2 font-display text-lg font-bold text-ink">Lease accepted &amp; signed</h2>
                  <p className="mt-1 text-xs text-ink-muted">Lease reference <span className="font-mono font-bold text-ink">{acceptedLease.lease_ref}</span> is active.</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <Link href="/checklist" className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">Open lease &amp; download PDF</Link>
                    <Link href="/tenant" className="rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink">Go to my dashboard</Link>
                  </div>
                </div>
              ) : isConfirmed ? (
                <div className="rounded-xl border border-emerald-trust/40 bg-accent-soft/40 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-trust" />
                  <p className="mt-2 font-semibold text-ink">This invitation has already been accepted.</p>
                  <Link href="/checklist" className="mt-3 inline-flex rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">View my leases</Link>
                </div>
              ) : !session ? (
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-ink">Sign in to review and accept this invitation</p>
                  <p className="text-xs text-ink-muted">
                    For your security, only the account registered with the invited phone number (ending in <strong>{data.invitation.tenant_phone_last3}</strong>) can accept this lease. Phone verification (OTP) is required.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <Link href={`/kyc?mode=login&next=${nextParam}`} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
                      <LogIn className="h-3.5 w-3.5" /> Log in to accept
                    </Link>
                    <Link href={`/kyc?mode=register&role=tenant&next=${nextParam}`} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink">
                      <UserPlus className="h-3.5 w-3.5 text-emerald-trust" /> Create tenant account
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-ink-muted">
                    Signed in as <strong className="text-ink">{activeUser?.full_name}</strong> ({activeUser?.phone}).
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button type="button" disabled={accepting} onClick={() => void acceptInvite()}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-trust px-5 py-3 text-sm font-semibold text-white hover:bg-[#0B7F75] disabled:opacity-50">
                      <Home className="h-4 w-4" /> {accepting ? "Signing lease…" : "Accept terms & sign lease"}
                    </button>
                    {(authErrorCode === 401 || authErrorCode === 403) && (
                      <button type="button" onClick={() => { logout(); }}
                        className="rounded-xl border border-line bg-surface px-4 py-3 text-xs font-semibold text-ink">
                        Switch account / log out
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
