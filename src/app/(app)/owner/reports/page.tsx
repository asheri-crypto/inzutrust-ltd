"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { FeeLedgerPanel } from "@/components/FeeLedgerPanel";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { downloadRentalReportPdf } from "@/lib/production-pdf";
import { fetchRows, formatRwf, type LeaseRow, type PaymentRow, type PropertyRow, type UnitRow, type UserRow } from "@/lib/data";

export default function OwnerReportsPage() {
  const { t, activeUser } = useAppContext();
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.all([
      fetchRows<LeaseRow>("leases", { eq: { owner_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
      fetchRows<PaymentRow>("payments", { limit: 500 }),
      fetchRows<PropertyRow>("properties", { eq: { owner_id: activeUser.id } }),
      fetchRows<UnitRow>("units", { limit: 500 }),
      fetchRows<UserRow>("users", { limit: 500 }),
    ]).then(([leaseRes, payRes, propRes, unitRes, userRes]) => {
      if (!active) return;
      setLeases(leaseRes.rows);
      setPayments(payRes.rows.filter((p) => leaseRes.rows.some((l) => l.id === p.lease_id)));
      setProperties(propRes.rows);
      setUnits(unitRes.rows);
      setUsers(userRes.rows);
      setError(leaseRes.error ?? payRes.error ?? propRes.error ?? unitRes.error ?? userRes.error);
    });
    return () => { active = false; };
  }, [activeUser]);

  const verifiedRevenue = payments.reduce((sum, p) => {
    const lease = leases.find((l) => l.id === p.lease_id);
    return sum + (lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0) + p.platform_fee_rwf;
  }, 0);
  const arrears = leases.filter((l) => l.status === "active" && !payments.some((p) => p.lease_id === l.id));

  const exportReport = async () => {
    setBusy(true);
    const code = await downloadRentalReportPdf(
      `RRA / Bank rental report for ${activeUser?.full_name ?? "owner"} · TIN ${activeUser?.tin_number ?? "not provided"}`,
      payments.map((p) => {
        const lease = leases.find((l) => l.id === p.lease_id);
        return {
          date: p.paid_at ?? p.created_at,
          reference: p.receipt_code,
          tenant: users.find((u) => u.id === p.tenant_id)?.full_name ?? p.tenant_id,
          property: `${properties.find((pr) => pr.id === units.find((u) => u.id === lease?.unit_id)?.property_id)?.building_name ?? "Unit"} · ${lease?.lease_ref ?? "-"}`,
          amount_rwf: (lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0) + p.platform_fee_rwf,
          status: p.status,
        };
      }),
    );
    setBusy(false);
    setNotice(code);
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        eyebrow={t("reports.eyebrow")}
        title={t("reports.title")}
        subtitle={t("reports.subtitle")}
        actions={
          <button
            type="button"
            disabled={busy || !payments.length}
            onClick={() => void exportReport()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {t("reports.exportRra")}
          </button>
        }
      />
      {error && <ErrorBanner message={error} />}
      {notice && <p className="mb-4 rounded-xl border border-emerald-trust/30 bg-accent-soft/50 px-4 py-2.5 text-xs font-semibold text-emerald-trust">Statement {notice} downloaded</p>}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("reports.annualRevenue")} value={formatRwf(verifiedRevenue)} />
        <StatCard label={t("reports.arrears")} value={String(arrears.length)} accent="gold" />
        <StatCard label={t("reports.tenant")} value={String(leases.length)} accent="neutral" />
      </div>

      {!payments.length ? (
        <div className="mt-5">
          <EmptyState title={t("empty.reports")} body={t("empty.paymentsBody")} />
        </div>
      ) : (
        <section className="executive-card mt-5 overflow-x-auto p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("reports.collectionLedger")}</h2>
          <table className="mt-3 w-full min-w-[520px] text-left text-xs">
            <thead>
              <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                <th className="py-2 pr-3">{t("receipts.code")}</th>
                <th className="py-2 pr-3">{t("receipts.date")}</th>
                <th className="py-2 pr-3">{t("reports.tenant")}</th>
                <th className="py-2 pr-3">{t("receipts.status")}</th>
                <th className="py-2 text-right">{t("receipts.amount")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {payments.map((p) => {
                const lease = leases.find((l) => l.id === p.lease_id);
                return (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-ink">{p.receipt_code}</td>
                    <td className="py-2.5 pr-3 text-ink-muted">{(p.paid_at ?? p.created_at).slice(0, 10)}</td>
                    <td className="py-2.5 pr-3 text-ink">{users.find((u) => u.id === p.tenant_id)?.full_name ?? p.tenant_id}</td>
                    <td className="py-2.5 pr-3 uppercase text-emerald-trust">{p.status}</td>
                    <td className="py-2.5 text-right font-mono text-ink">{formatRwf((lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0) + p.platform_fee_rwf)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      <FeeLedgerPanel scope={{ owner_lease_ids: leases.map((l) => l.id) }} scopeLabel={`Owner fee statement · ${activeUser?.full_name ?? ""} · TIN ${activeUser?.tin_number ?? "-"}`} />
    </div>
  );
}
