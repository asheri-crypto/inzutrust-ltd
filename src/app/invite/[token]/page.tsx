"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Home, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { ErrorBanner } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { apiFetch } from "@/lib/auth";
import { localizeServerError } from "@/lib/server-error-i18n";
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
  const { session, activeUser, logout, refresh, t, language } = useAppContext();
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
        if (!res.ok) throw new Error(body.error || t("ui.err.loadInvitation"));
        if (active) setData(body as InvitePublicPayload);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : t("ui.err.loadInvitation"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token, t]);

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
      setError(e instanceof Error ? e.message : t("ui.err.acceptInvite"));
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
          <Link href="/verify" className="text-xs font-semibold text-emerald-trust underline">{t("ui.invitePage.publicVerification")}</Link>
        </div>

        {loading ? (
          <div className="executive-card p-8 text-sm text-ink-muted">{t("ui.invitePage.loading")}</div>
        ) : !data ? (
          <div className="executive-card space-y-4 p-8 text-center">
            <h1 className="font-display text-xl font-bold text-ink">{t("ui.invitePage.unavailableTitle")}</h1>
            <p className="text-sm text-ink-muted">{localizeServerError(error, language) || t("ui.invitePage.invalidLink")}</p>
            <Link href="/" className="inline-flex rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">{t("ui.invitePage.backHome")}</Link>
          </div>
        ) : (
          <div className="space-y-5">
            <section className="executive-card p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-trust">{t("ui.invitePage.secureLeaseInvitation")}</p>
                  <h1 className="mt-1 font-display text-2xl font-extrabold text-ink">
                    {data.property?.building_name ?? t("ui.invitePage.rentalProperty")} · {t("ui.doc.unit", { code: data.unit?.unit_number ?? "—" })}
                  </h1>
                  <p className="mt-1 text-sm text-ink-muted">
                    {data.property ? `${data.property.district} · ${data.property.sector}` : ""}
                    {data.unit?.unit_type ? ` · ${data.unit.unit_type}` : ""}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${isConfirmed ? "bg-emerald-trust text-white" : "bg-amber-500 text-obsidian"}`}>
                  {isConfirmed ? t("ui.invitePage.accepted") : data.invitation.status === "pending" ? t("ui.invitePage.statusPending") : data.invitation.status === "registered" ? t("ui.invitePage.statusRegistered") : t("ui.invitePage.statusPending")}
                </span>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
                  <p className="text-ink-muted">{t("ui.doc.landlord")}</p>
                  <p className="mt-1 font-display text-base font-bold text-ink">{data.owner.full_name}</p>
                  <p className="mt-0.5 font-mono text-ink-muted">{data.owner.phone}</p>
                  <p className="mt-2 text-[0.65rem] text-ink-muted">{t("ui.invitePage.inviteCode", { code: data.invitation.owner_invite_code })}</p>
                </div>
                <div className="rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
                  <p className="text-ink-muted">{t("ui.invitePage.invitedTenant")}</p>
                  <p className="mt-1 font-display text-base font-bold text-ink">{data.invitation.tenant_full_name}</p>
                  <p className="mt-0.5 font-mono text-ink-muted">{data.invitation.tenant_phone_masked}</p>
                  <p className="mt-0.5 font-mono text-ink-muted">{t("ui.invitePage.nid", { code: data.invitation.tenant_national_id_masked })}</p>
                </div>
              </div>

              <h2 className="mt-6 font-display text-base font-bold text-ink">{t("ui.invitePage.termsOffered")}</h2>
              <dl className="mt-3 grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface-muted/30 p-4 text-xs sm:grid-cols-3">
                <div><dt className="text-ink-muted">{t("ui.doc.monthlyRent")}</dt><dd className="mt-1 font-mono text-base font-bold text-emerald-trust">{formatRwf(data.terms.monthly_rent_rwf)}</dd></div>
                <div><dt className="text-ink-muted">{t("ui.doc.serviceCharge")}</dt><dd className="mt-1 font-mono font-semibold text-ink">{formatRwf(data.terms.service_charge_rwf)}</dd></div>
                <div><dt className="text-ink-muted">{t("ui.owner.securityDeposit")}</dt><dd className="mt-1 font-mono font-semibold text-ink">{formatRwf(data.terms.deposit_rwf)}</dd></div>
                <div><dt className="text-ink-muted">{t("ui.invitePage.rentDueDay")}</dt><dd className="mt-1 font-semibold text-ink">{t("ui.invitePage.dayOfMonth", { day: data.terms.due_day_of_month })}</dd></div>
                <div><dt className="text-ink-muted">{t("ui.owner.gracePeriodDays")}</dt><dd className="mt-1 font-semibold text-ink">{t("ui.invitePage.daysCount", { count: data.terms.grace_period_days })}</dd></div>
                <div><dt className="text-ink-muted">{t("ui.owner.advanceMonths")}</dt><dd className="mt-1 font-semibold text-ink">{t("ui.invitePage.monthsCount", { count: data.terms.advance_months })}</dd></div>
                <div className="col-span-2"><dt className="text-ink-muted">{t("ui.invitePage.leasePeriod")}</dt><dd className="mt-1 font-semibold text-ink">{data.terms.start_date} → {data.terms.end_date}</dd></div>
                <div><dt className="text-ink-muted">{t("ui.invitePage.firstMonthFee")}</dt><dd className="mt-1 font-mono font-semibold text-ink">{formatRwf((data.terms.monthly_rent_rwf + data.terms.service_charge_rwf) * Math.max(1, data.terms.advance_months) + 2000)}</dd></div>
              </dl>

              <div className="mt-5 rounded-xl border border-emerald-trust/25 bg-accent-soft/30 p-4 text-xs leading-relaxed text-ink-muted">
                <p className="flex items-center gap-2 font-semibold text-emerald-trust"><ShieldCheck className="h-4 w-4" /> {t("ui.invitePage.howAcceptanceWorks")}</p>
                <p className="mt-1.5">{t("ui.invitePage.acceptBody")}</p>
              </div>
            </section>

            <section className="executive-card space-y-4 p-6">
              {error && <ErrorBanner message={error} title={authErrorCode === 403 ? t("ui.invitePage.accountMismatch") : t("ui.invitePage.actionNeeded")} />}

              {acceptedLease ? (
                <div className="rounded-xl border border-emerald-trust/40 bg-accent-soft/50 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-trust" />
                  <h2 className="mt-2 font-display text-lg font-bold text-ink">{t("ui.invitePage.leaseAcceptedSigned")}</h2>
                  <p className="mt-1 text-xs text-ink-muted">{t("ui.invitePage.leaseRefActive", { code: acceptedLease.lease_ref })}</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <Link href="/checklist" className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">{t("ui.invitePage.openLeasePdf")}</Link>
                    <Link href="/tenant" className="rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink">{t("ui.invitePage.goToDashboard")}</Link>
                  </div>
                </div>
              ) : isConfirmed ? (
                <div className="rounded-xl border border-emerald-trust/40 bg-accent-soft/40 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-trust" />
                  <p className="mt-2 font-semibold text-ink">{t("ui.invitePage.alreadyAccepted")}</p>
                  <Link href="/checklist" className="mt-3 inline-flex rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">{t("ui.invitePage.viewMyLeases")}</Link>
                </div>
              ) : !session ? (
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-ink">{t("ui.invitePage.signInToReview")}</p>
                  <p className="text-xs text-ink-muted">
                    {t("ui.invitePage.securityNote", { digits: data.invitation.tenant_phone_last3 })}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <Link href={`/kyc?mode=login&next=${nextParam}`} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
                      <LogIn className="h-3.5 w-3.5" /> {t("ui.invitePage.logInAccept")}
                    </Link>
                    <Link href={`/kyc?mode=register&role=tenant&next=${nextParam}`} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink">
                      <UserPlus className="h-3.5 w-3.5 text-emerald-trust" /> {t("ui.invitePage.createTenantAccount")}
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-ink-muted">
                    {t("ui.invitePage.signedInAs")} <strong className="text-ink">{activeUser?.full_name}</strong> ({activeUser?.phone}).
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button type="button" disabled={accepting} onClick={() => void acceptInvite()}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-trust px-5 py-3 text-sm font-semibold text-white hover:bg-[#0B7F75] disabled:opacity-50">
                      <Home className="h-4 w-4" /> {accepting ? t("ui.invitePage.signingLease") : t("ui.invitePage.acceptSign")}
                    </button>
                    {(authErrorCode === 401 || authErrorCode === 403) && (
                      <button type="button" onClick={() => { logout(); }}
                        className="rounded-xl border border-line bg-surface px-4 py-3 text-xs font-semibold text-ink">
                        {t("ui.invitePage.switchAccount")}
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
