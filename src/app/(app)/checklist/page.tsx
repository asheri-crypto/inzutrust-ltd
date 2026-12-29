"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, FileCheck2, PenLine, QrCode } from "lucide-react";
import { EscrowTracker } from "@/components/EscrowTracker";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { EmptyState, ErrorBanner, PageHeader } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { apiFetch } from "@/lib/auth";
import { downloadDigitalLeasePdf } from "@/lib/production-pdf";
import { formatRwf, type LeaseRow, type PropertyRow, type UnitRow, type UserRow } from "@/lib/data";

export default function ChecklistPage() {
  const { t, activeUser, role } = useAppContext();
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ leases: LeaseRow[]; properties: PropertyRow[]; units: UnitRow[]; users: UserRow[] }>("/api/leases");
      setLeases(res.leases);
      setProperties(res.properties);
      setUnits(res.units);
      setUsers(res.users);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.err.loadLeases"));
    }
  }, [t]);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.resolve().then(() => (active ? load() : undefined));
    return () => { active = false; };
  }, [activeUser, load]);

  const exportLease = async (lease: LeaseRow) => {
    const unit = units.find((u) => u.id === lease.unit_id);
    const property = properties.find((p) => p.id === unit?.property_id) ?? null;
    const tenant = users.find((u) => u.id === lease.tenant_id) ?? null;
    const owner = users.find((u) => u.id === lease.owner_id) ?? null;
    await downloadDigitalLeasePdf(lease, property, unit?.unit_number ?? lease.unit_id, tenant, owner, window.location.origin);
  };

  const signLease = async (lease: LeaseRow) => {
    setBusyId(lease.id);
    setError(null);
    try {
      await apiFetch("/api/leases/sign", { method: "POST", body: JSON.stringify({ lease_id: lease.id }) });
      setNotice(t("ui.check.signatureRecorded", { lease: lease.lease_ref }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.err.signLease"));
    } finally {
      setBusyId(null);
    }
  };

  const isTenantSide = (lease: LeaseRow) => lease.tenant_id === activeUser?.id && role !== "owner";

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("check.eyebrow")} title={t("check.title")} subtitle={t("check.subtitle")} />
      {error && <ErrorBanner message={error} title={t("ui.common.notice")} onRetry={() => void load()} />}
      {notice && <p className="mb-4 rounded-xl border border-emerald-trust/30 bg-accent-soft/50 px-4 py-2.5 text-xs font-semibold text-emerald-trust">{notice}</p>}
      <GraceCountdownBanner lease={leases.find((l) => l.status === "active") ?? leases[0] ?? null} />

      <section className="executive-card p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <FileCheck2 className="h-5 w-5 text-emerald-trust" />
          <h2 className="font-display text-base font-bold text-ink">{t("check.leaseStatus")}</h2>
        </div>
        {!leases.length ? (
          <div className="mt-4">
            <EmptyState title={t("empty.leases")} body={t("empty.leasesBody")} />
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {leases.map((lease) => {
              const unit = units.find((u) => u.id === lease.unit_id);
              const property = properties.find((p) => p.id === unit?.property_id);
              const counterparty = users.find((u) => u.id === (isTenantSide(lease) ? lease.owner_id : lease.tenant_id));
              const needsMySignature =
                lease.status === "active" || lease.status === "draft"
                  ? (isTenantSide(lease) ? !lease.tenant_signed_at : !lease.owner_signed_at)
                  : false;
              return (
                <article key={lease.id} className="rounded-xl border border-line bg-surface-muted/50 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-sm font-bold text-ink">{lease.lease_ref}</p>
                      <p className="mt-1 text-xs font-semibold text-ink">
                        {property?.building_name ?? t("ui.checklist.property")} · {t("ui.doc.unit", { code: unit?.unit_number ?? "-" })} · {t("ui.status.leaseActive")}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {counterparty ? `${isTenantSide(lease) ? t("ui.doc.landlord") : t("ui.doc.tenant")}: ${counterparty.full_name}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {t("check.startDate")}: {lease.start_date} · {t("check.endDate")}: {lease.end_date}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {t("check.deposit")}: {formatRwf(lease.deposit_rwf)} · {t("owner3.rent")}: {formatRwf(lease.monthly_rent_rwf + lease.service_charge_rwf)} · {t("ui.doc.dayPlusGrace", { day: lease.due_day_of_month, days: lease.grace_period_days })}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {needsMySignature && (
                        <button
                          type="button"
                          disabled={busyId === lease.id}
                          onClick={() => void signLease(lease)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-champagne px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          <PenLine className="h-3.5 w-3.5" />
                          {busyId === lease.id ? t("ui.checklist.signing") : isTenantSide(lease) ? t("check.signTenant") : t("check.signOwner")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void exportLease(lease)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t("check.downloadLeasePdf")}
                      </button>
                      <Link
                        href={`/verify/${encodeURIComponent(lease.lease_ref)}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink"
                      >
                        <QrCode className="h-3.5 w-3.5 text-emerald-trust" /> {t("ui.checklist.verifyOnline")}
                      </Link>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-[0.66rem]">
                    <span className={`rounded-full border px-2.5 py-1 font-semibold ${lease.owner_signed_at ? "border-emerald-trust/40 bg-accent-soft/50 text-emerald-trust" : "border-line bg-surface text-ink-muted"}`}>
                      {t("check.signedByOwner")}: {lease.owner_signed_at ? new Date(lease.owner_signed_at).toLocaleDateString() : t("ui.common.pending")}
                    </span>
                    <span className={`rounded-full border px-2.5 py-1 font-semibold ${lease.tenant_signed_at ? "border-emerald-trust/40 bg-accent-soft/50 text-emerald-trust" : "border-line bg-surface text-ink-muted"}`}>
                      {t("check.signedByTenant")}: {lease.tenant_signed_at ? new Date(lease.tenant_signed_at).toLocaleDateString() : t("ui.common.pending")}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <EscrowTracker leases={leases} />

      <section className="executive-card mt-5 p-5">
        <h2 className="font-display text-base font-bold text-ink">{t("check.clausesTitle")}</h2>
        <ol className="mt-3 space-y-2 text-xs leading-relaxed text-ink-muted">
          {[t("check.clause1"), t("check.clause2"), t("check.clause3"), t("check.clause4"), t("check.clause5")].map((clause) => (
            <li key={clause} className="rounded-lg border border-line bg-surface-muted/40 p-3">{clause}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}
