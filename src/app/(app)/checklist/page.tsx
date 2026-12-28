"use client";

import { useEffect, useState } from "react";
import { Download, FileCheck2 } from "lucide-react";
import { EscrowTracker } from "@/components/EscrowTracker";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { EmptyState, ErrorBanner, PageHeader } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { downloadDigitalLeasePdf } from "@/lib/production-pdf";
import { fetchRows, formatRwf, type LeaseRow, type PropertyRow, type UnitRow } from "@/lib/data";

export default function ChecklistPage() {
  const { t, activeUser, users } = useAppContext();
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.all([
      fetchRows<LeaseRow>("leases", { eq: { owner_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
      fetchRows<PropertyRow>("properties", { eq: { owner_id: activeUser.id } }),
      fetchRows<UnitRow>("units", { limit: 500 }),
    ]).then(([leaseRes, propRes, unitRes]) => {
      if (!active) return;
      setLeases(leaseRes.rows);
      setProperties(propRes.rows);
      setUnits(unitRes.rows);
      setError(leaseRes.error ?? propRes.error ?? unitRes.error);
    });
    return () => { active = false; };
  }, [activeUser]);

  const exportLease = async (lease: LeaseRow) => {
    const unit = units.find((u) => u.id === lease.unit_id);
    const property = properties.find((p) => p.id === unit?.property_id) ?? null;
    const tenant = users.find((u) => u.id === lease.tenant_id) ?? null;
    const owner = users.find((u) => u.id === lease.owner_id) ?? null;
    await downloadDigitalLeasePdf(lease, property, unit?.unit_number ?? lease.unit_id, tenant, owner);
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("check.eyebrow")} title={t("check.title")} subtitle={t("check.subtitle")} />
      {error && <ErrorBanner message={error} />}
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
            {leases.map((lease) => (
              <article key={lease.id} className="rounded-xl border border-line bg-surface-muted/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-bold text-ink">{lease.lease_ref}</p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {t("check.startDate")}: {lease.start_date} · {t("check.endDate")}: {lease.end_date}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {t("check.deposit")}: {formatRwf(lease.deposit_rwf)} · {t("owner3.rent")}: {formatRwf(lease.monthly_rent_rwf + lease.service_charge_rwf)} · Day {lease.due_day_of_month} (+{lease.grace_period_days}d grace)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void exportLease(lease)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t("check.downloadLeasePdf")}
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-[0.66rem]">
                  <span className="rounded-full border border-emerald-trust/40 bg-accent-soft/50 px-2.5 py-1 font-semibold text-emerald-trust">
                    {t("check.signedByOwner")}: {lease.owner_signed_at ? "YES" : "PENDING"}
                  </span>
                  <span className="rounded-full border border-line bg-surface px-2.5 py-1 font-semibold text-ink-muted">
                    {t("check.signedByTenant")}: {lease.tenant_signed_at ? "YES" : "PENDING"}
                  </span>
                </div>
              </article>
            ))}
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
