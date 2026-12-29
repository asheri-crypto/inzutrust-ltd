"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, QrCode } from "lucide-react";
import { FeeLedgerPanel } from "@/components/FeeLedgerPanel";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { apiFetch } from "@/lib/auth";
import { downloadRentalReportPdf } from "@/lib/production-pdf";
import { formatRwf, isPaymentVerified, type LeaseRow, type PaymentRow, type PropertyRow, type UnitRow, type UserRow } from "@/lib/data";

export default function OwnerReportsPage() {
  const { t, activeUser } = useAppContext();
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.all([
      apiFetch<{ leases: LeaseRow[]; properties: PropertyRow[]; units: UnitRow[]; users: UserRow[] }>("/api/leases"),
      apiFetch<{ payments: PaymentRow[] }>("/api/payments"),
    ]).then(([lRes, pRes]) => {
      if (!active) return;
      setLeases(lRes.leases);
      setProperties(lRes.properties);
      setUnits(lRes.units);
      setUsers(lRes.users);
      // Only verified rent payments appear on RRA / bank income reports.
      setPayments(pRes.payments.filter((p) => isPaymentVerified(p)));
      setLoading(false);
    }).catch((e) => {
      if (!active) return;
      setError(e instanceof Error ? e.message : t("ui.err.loadReport"));
      setLoading(false);
    });
    return () => { active = false; };
  }, [activeUser, t]);

  const verifiedRevenue = payments.reduce(
    (sum, p) => sum + (Number(p.rent_amount_paid_rwf) || 0),
    0,
  );
  const arrears = leases.filter((l) => l.status === "active" && !payments.some((p) => p.lease_id === l.id));

  const exportReport = async () => {
    setBusy(true);
    const code = await downloadRentalReportPdf(
      `RRA / Bank verified rental income report for ${activeUser?.full_name ?? "owner"} · TIN ${activeUser?.tin_number ?? "not provided"}`,
      payments.map((p) => {
        const lease = leases.find((l) => l.id === p.lease_id);
        const unit = units.find((u) => u.id === lease?.unit_id);
        const prop = properties.find((pr) => pr.id === unit?.property_id);
        return {
          date: p.paid_at ?? p.created_at,
          reference: p.receipt_code,
          tenant: users.find((u) => u.id === p.tenant_id)?.full_name ?? t("ui.doc.tenant"),
          property: `${prop?.building_name ?? "Unit"} ${unit?.unit_number ?? ""} · ${lease?.lease_ref ?? "-"}`,
          amount_rwf: Number(p.rent_amount_paid_rwf) || 0,
          status: t("ui.status.paymentVerified"),
        };
      }),
      window.location.origin,
    );
    setBusy(false);
    setIssuedCode(code);
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        eyebrow={t("reports.eyebrow")}
        title={t("reports.title")}
        subtitle={`${t("reports.subtitle")} Only verified rent payments are included (platform fees excluded).`}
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
      {error && <ErrorBanner message={error} title={t("ui.common.notice")} />}
      {issuedCode && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-trust/30 bg-accent-soft/50 px-4 py-3 text-xs font-semibold text-emerald-trust">
          <span>{t("ui.reports.verifiedReport", { code: issuedCode })}</span>
          <Link href={`/verify/${issuedCode}`} className="inline-flex items-center gap-1 underline">
            <QrCode className="h-3.5 w-3.5" /> {t("ui.checklist.verifyOnline")}
          </Link>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("reports.annualRevenue")} value={formatRwf(verifiedRevenue)} hint={t("ui.reports.revenueHint")} />
        <StatCard label={t("reports.arrears")} value={String(arrears.length)} accent="gold" hint={t("ui.reports.arrearsHint")} />
        <StatCard label={t("reports.tenant")} value={String(leases.length)} accent="neutral" />
      </div>

      {!loading && !payments.length ? (
        <div className="mt-5">
          <EmptyState title={t("empty.reports")} body="Verified rent payments appear here after landlord confirmation. Pending submissions never appear in income reports." />
        </div>
      ) : (
        <section className="executive-card mt-5 overflow-x-auto p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("reports.collectionLedger")}</h2>
          <table className="mt-3 w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                <th className="py-2 pr-3">{t("receipts.code")}</th>
                <th className="py-2 pr-3">{t("receipts.date")}</th>
                <th className="py-2 pr-3">{t("reports.tenant")}</th>
                <th className="py-2 pr-3">{t("ui.common.lease")}</th>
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
                    <td className="py-2.5 pr-3 text-ink">{users.find((u) => u.id === p.tenant_id)?.full_name ?? t("ui.doc.tenant")}</td>
                    <td className="py-2.5 pr-3 font-mono text-ink-muted">{lease?.lease_ref ?? "-"}</td>
                    <td className="py-2.5 pr-3 font-semibold uppercase text-emerald-trust">{t("ui.status.paymentVerified")}</td>
                    <td className="py-2.5 text-right font-mono text-ink">{formatRwf(Number(p.rent_amount_paid_rwf) || 0)}</td>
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
