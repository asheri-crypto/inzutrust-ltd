"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Share2 } from "lucide-react";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { ShareLinks } from "@/components/ShareLinks";
import { useAppContext } from "@/context/AppContext";
import {
  fetchRows,
  formatRwf,
  insertRow,
  makeCode,
  updateRow,
  type LeaseRow,
  type TenantInvitationRow,
  type UnitRow,
} from "@/lib/data";

export default function InviteTokenPage({ params }: { params: Promise<{ token: string }> }) {
  const { t, activeUser } = useAppContext();
  const [token, setToken] = useState<string>("");
  const [invitation, setInvitation] = useState<TenantInvitationRow | null>(null);
  const [unit, setUnit] = useState<UnitRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { token: resolved } = await params;
      if (!active) return;
      setToken(resolved);
      const { rows, error: fetchError } = await fetchRows<TenantInvitationRow>("tenant_invitations", {
        eq: { invite_token: resolved },
        limit: 1,
      });
      if (!active) return;
      setInvitation(rows[0] ?? null);
      setError(fetchError);
      if (rows[0]) {
        const unitRes = await fetchRows<UnitRow>("units", { eq: { id: rows[0].unit_id }, limit: 1 });
        if (active) setUnit(unitRes.rows[0] ?? null);
      }
    })();
    return () => { active = false; };
  }, [params]);

  const accept = async () => {
    if (!invitation || !activeUser || activeUser.owner_invite_code) return;
    setBusy(true);
    const today = new Date();
    const end = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());
    const { row: lease, error: leaseError } = await insertRow<LeaseRow>("leases", {
      owner_id: invitation.owner_id,
      tenant_id: activeUser.id,
      unit_id: invitation.unit_id,
      business_name: null,
      lease_ref: makeCode("LS", 6),
      status: "active",
      due_day_of_month: 5,
      grace_period_days: 3,
      advance_months: 0,
      monthly_rent_rwf: invitation.monthly_rent_rwf,
      service_charge_rwf: unit?.service_charge_rwf ?? 0,
      deposit_rwf: invitation.monthly_rent_rwf,
      start_date: today.toISOString().slice(0, 10),
      end_date: end.toISOString().slice(0, 10),
      tenant_signed_at: new Date().toISOString(),
      owner_signed_at: null,
    });
    setBusy(false);
    if (leaseError || !lease) { setError(leaseError ?? "Could not accept invitation."); return; }
    await updateRow<TenantInvitationRow>("tenant_invitations", invitation.id, {
      status: "registered",
      tenant_phone: activeUser.phone,
      tenant_national_id: activeUser.national_id,
    });
    setInvitation({ ...invitation, status: "registered" });
    setNotice(`${t("invite.complete")} · ${lease.lease_ref}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("invite.backGateway")}
          </Link>
          <span className="font-mono text-[0.65rem] uppercase tracking-wider text-emerald-trust">{t("invite.eyebrow")}</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        <PageHeader eyebrow={t("invite.eyebrow")} title={t("invite.title")} subtitle={t("invite.subtitle")} />
        {error && <ErrorBanner message={error} />}
        {notice && (
          <div className="mb-5 rounded-xl border border-emerald-trust/40 bg-accent-soft/60 p-4 text-sm font-semibold text-emerald-trust">
            <CheckCircle2 className="mr-2 inline h-4 w-4" />
            {notice} · <Link href="/tenant" className="underline">{t("invite.goToPassport")} →</Link>
          </div>
        )}

        {!invitation ? (
          <EmptyState title={t("invite.invalidTitle")} body={t("invite.invalidBody")} action={
            <Link href="/" className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">{t("invite.backGateway")}</Link>
          } />
        ) : (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <StatCard label={t("invite.tokenLabel")} value={invitation.invite_token} />
              <StatCard label={t("invite.rentLabel")} value={formatRwf(invitation.monthly_rent_rwf)} accent="gold" />
              <StatCard label={t("owner3.status")} value={invitation.status} accent="neutral" />
            </div>

            <section className="executive-card p-5 sm:p-6">
              <h2 className="font-display text-base font-bold text-ink">{t("invite.detailsAccurate")}</h2>
              <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-2">
                <div><dt className="text-ink-muted">{t("invite.ownerLabel")}</dt><dd className="mt-1 font-mono font-bold text-ink">{invitation.owner_invite_code}</dd></div>
                <div><dt className="text-ink-muted">{t("invite.unitLabel")}</dt><dd className="mt-1 font-mono text-ink">{unit?.unit_number ?? invitation.unit_id}</dd></div>
                <div><dt className="text-ink-muted">{t("auth.phone")}</dt><dd className="mt-1 font-mono text-ink">{invitation.tenant_phone}</dd></div>
                <div><dt className="text-ink-muted">{t("auth.nationalId")}</dt><dd className="mt-1 font-mono text-ink">{invitation.tenant_national_id}</dd></div>
              </dl>
              <p className="mt-4 rounded-xl border border-line bg-surface-muted/50 p-3 text-xs text-ink-muted">{t("invite.landlordNote")}</p>

              <div className="mt-5 flex flex-wrap gap-2">
                {invitation.status !== "registered" && (
                  activeUser && !activeUser.owner_invite_code ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void accept()}
                      className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {busy ? t("common.loading") : t("invite.complete")}
                    </button>
                  ) : (
                    <>
                      <Link href={`/kyc?mode=register&role=tenant&owner=${encodeURIComponent(invitation.owner_invite_code)}`}
                        className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
                        {t("auth.register")}
                      </Link>
                      <Link href="/kyc?mode=login&role=tenant"
                        className="rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink">
                        {t("auth.login")}
                      </Link>
                    </>
                  )
                )}
                <Link href="/tenant" className="rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink">
                  {t("invite.goToPassport")}
                </Link>
              </div>
            </section>

            <section className="executive-card p-5">
              <div className="flex items-center gap-2">
                <Share2 className="h-4 w-4 text-emerald-trust" />
                <h2 className="font-display text-sm font-bold text-ink">{t("share.inviteTitle")}</h2>
              </div>
              <p className="mt-1 text-xs text-ink-muted">{t("owner.inviteHint")}</p>
              <div className="mt-3">
                <ShareLinks kind="invite" code={invitation.owner_invite_code} url={`${typeof window !== "undefined" ? window.location.origin : "https://inzutrust.rw"}/invite/${token}`} />
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
