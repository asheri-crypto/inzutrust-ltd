"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileText, Landmark, TrendingUp } from "lucide-react";
import { ReportIcon, VerifiedSealIcon } from "@/components/Icons";
import { Badge, BarChart, EmptyState, KpiCard, PageHeader, S3 } from "@/components/Sprint3UI";
import { useAppContext } from "@/context/AppContext";
import { downloadRentalReportPdf } from "@/lib/sprint3-pdf";
import {
  formatMoney,
  getOwnerPayments,
  getUnits,
  syncUnits,
  type OwnerCollectionRecord,
  type UnitRecord,
} from "@/lib/sprint3-store";

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export default function OwnerReportsPage() {
  const { t, activeUser } = useAppContext();
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [payments, setPayments] = useState<OwnerCollectionRecord[]>([]);
  const [exported, setExported] = useState("");

  const refresh = useCallback(() => {
    setUnits(getUnits());
    setPayments(getOwnerPayments());
  }, []);

  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(async () => {
      if (mounted) refresh();
      await syncUnits();
      if (mounted) refresh();
    });
    return () => {
      mounted = false;
    };
  }, [refresh]);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIndex = now.getMonth();
  const months = useMemo(
    () => Array.from({ length: 12 }, (_, i) => monthKey(new Date(currentYear, currentMonthIndex - (11 - i), 1))),
    [currentYear, currentMonthIndex],
  );
  const monthlyTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of payments) map.set(p.month, (map.get(p.month) ?? 0) + p.amount_rwf);
    return months.map((m) => map.get(m) ?? 0);
  }, [payments, months]);
  const currentMonth = months[months.length - 1];
  const currentMonthPayments = payments.filter((p) => p.month === currentMonth);
  const totalYear = monthlyTotals.reduce((sum, value) => sum + value, 0);
  const expectedMonthly = units
    .filter((u) => u.status === "occupied")
    .reduce((sum, u) => sum + u.monthly_rent_rwf + u.service_charge_rwf, 0);

  const ledgerUnits = useMemo(
    () =>
      units.filter((u) => u.status === "occupied").map((unit) => {
        const collected = currentMonthPayments
          .filter((p) => p.unit_id === unit.id)
          .reduce((sum, p) => sum + p.amount_rwf, 0);
        const expected = unit.monthly_rent_rwf + unit.service_charge_rwf;
        return { unit, collected, expected, arrears: Math.max(0, expected - collected) };
      }),
    [units, currentMonthPayments],
  );

  const ranking = useMemo(() => {
    const byTenant = new Map<string, { name: string; score: number; payments: number; total: number }>();
    for (const unit of units) {
      if (unit.status !== "occupied" || !unit.tenant_name) continue;
      const key = unit.tenant_name;
      const existing = byTenant.get(key) ?? {
        name: key,
        score: unit.tenant_score ?? 800,
        payments: 0,
        total: 0,
      };
      const paid = payments.filter((p) => p.unit_id === unit.id).length;
      byTenant.set(key, {
        name: key,
        score: Math.max(existing.score, unit.tenant_score ?? 800),
        payments: existing.payments + paid,
        total: existing.total + 1,
      });
    }
    return [...byTenant.values()].sort((a, b) => b.score - a.score);
  }, [units, payments]);

  const exportPdf = async (kind: "rra" | "bank") => {
    await downloadRentalReportPdf({
      kind,
      ownerName: activeUser.full_name,
      ownerTin: activeUser.tin,
      units,
      payments,
    });
    setExported(t(kind === "rra" ? "reports.exportRra" : "reports.exportBank"));
  };

  return (
    <div>
      <PageHeader
        eyebrow={t("reports.eyebrow")}
        title={t("reports.title")}
        subtitle={t("reports.subtitle")}
        actions={
          <>
            <button type="button" onClick={() => void exportPdf("rra")} className={S3.btnPrimary}>
              <Download className="h-4 w-4" />
              {t("reports.exportRra")}
            </button>
            <button type="button" onClick={() => void exportPdf("bank")} className={S3.btnSecondary}>
              <Landmark className="h-4 w-4" />
              {t("reports.exportBank")}
            </button>
          </>
        }
      />

      {exported && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-trust/40 bg-accent-soft/40 px-4 py-3 text-xs font-semibold text-emerald-trust">
          <span className="inline-flex items-center gap-2"><FileText className="h-4 w-4" />{exported} · {t("reports.exported")}</span>
          <button type="button" onClick={() => setExported("")}>×</button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiCard
          label={t("reports.monthlyRevenue")}
          value={formatMoney(currentMonthPayments.reduce((s, p) => s + p.amount_rwf, 0))}
          sub={`${currentMonth} · expected ${formatMoney(expectedMonthly)}`}
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <KpiCard
          label={t("reports.months12")}
          value={formatMoney(totalYear)}
          sub="Verified INZUTRUST collections"
          icon={<ReportIcon size={20} />}
          accent="obsidian"
        />
        <KpiCard
          label={t("reports.reliabilityRanking")}
          value={`${ranking.length}`}
          sub={`${ranking.filter((r) => r.score >= 850).length} Gold / Silver tenants`}
          icon={<VerifiedSealIcon size={20} />}
          accent="gold"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="executive-card p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("reports.monthlyRevenue")}</h2>
          <p className="mt-1 text-xs text-ink-muted">{t("reports.months12")} (RWF)</p>
          <div className="mt-4">
            <BarChart
              labels={months.map((m) => MONTH_LABELS[Number(m.slice(5)) - 1])}
              values={monthlyTotals}
              formatValue={(v) => `${Math.round(v / 1000)}k`}
            />
          </div>
        </section>
        <section className="executive-card p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("reports.annualRevenue")}</h2>
          <p className="mt-1 text-xs text-ink-muted">{t("reports.rraNote")}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-line bg-surface-muted/40 p-4">
              <p className="text-[0.68rem] text-ink-muted">RRA Declaration</p>
              <p className="mt-1 font-display text-lg font-extrabold text-ink">{formatMoney(totalYear)}</p>
              <p className="mt-1 text-[0.65rem] text-ink-muted">{activeUser.tin} · TIN</p>
            </div>
            <div className="rounded-xl border border-line bg-surface-muted/40 p-4">
              <p className="text-[0.68rem] text-ink-muted">Bank Income Proof</p>
              <p className="mt-1 font-display text-lg font-extrabold text-emerald-trust">
                {formatMoney(Math.round(totalYear / 12))}/mo
              </p>
              <p className="mt-1 text-[0.65rem] text-ink-muted">{t("reports.bankNote")}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => void exportPdf("rra")} className={S3.btnDark}>
              <Download className="h-4 w-4" />
              {t("reports.exportRra")}
            </button>
            <button type="button" onClick={() => void exportPdf("bank")} className={S3.btnSecondary}>
              <Download className="h-4 w-4" />
              {t("reports.exportBank")}
            </button>
          </div>
        </section>
      </div>

      <section className="executive-card mt-6 p-5">
        <h2 className="font-display text-base font-bold text-ink">{t("reports.collectionLedger")}</h2>
        {ledgerUnits.length === 0 ? (
          <div className="mt-4"><EmptyState>{t("reports.noRevenue")}</EmptyState></div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse">
              <thead>
                <tr className="border-b border-line">
                  <th className={S3.th}>{t("reports.unitCode")}</th>
                  <th className={S3.th}>{t("reports.tenant")}</th>
                  <th className={S3.th}>{t("owner3.filterBuilding")}</th>
                  <th className={S3.th}>{t("reports.due")}</th>
                  <th className={S3.th}>{t("reports.paid")}</th>
                  <th className={S3.th}>{t("reports.arrears")}</th>
                </tr>
              </thead>
              <tbody>
                {ledgerUnits.map(({ unit, expected, collected, arrears }) => (
                  <tr key={unit.id} className="border-b border-line/70 last:border-0">
                    <td className={`${S3.td} font-mono font-semibold`}>{unit.unit_code}</td>
                    <td className={S3.td}>{unit.tenant_name}</td>
                    <td className={S3.td}>{unit.property_name} · {unit.floor}</td>
                    <td className={`${S3.td} font-mono`}>{formatMoney(expected)}</td>
                    <td className={`${S3.td} font-mono font-semibold text-emerald-trust`}>{formatMoney(collected)}</td>
                    <td className={S3.td}>
                      <Badge tone={arrears > 0 ? "red" : "emerald"}>{formatMoney(arrears)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="executive-card mt-6 p-5">
        <h2 className="font-display text-base font-bold text-ink">{t("reports.reliabilityRanking")}</h2>
        <div className="mt-4 space-y-3">
          {ranking.map((row, index) => (
            <div key={row.name} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-muted/40 px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-obsidian font-display text-xs font-bold text-white">
                  #{index + 1}
                </span>
                <div>
                  <p className="text-xs font-bold text-ink">{row.name}</p>
                  <p className="text-[0.68rem] text-ink-muted">
                    {row.payments} verified receipts · {row.score >= 900 ? "Gold" : row.score >= 750 ? "Silver" : "Watch"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-2 w-28 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-emerald-trust" style={{ width: `${(row.score / 1000) * 100}%` }} />
                </div>
                <span className="font-mono text-xs font-bold text-ink">{row.score} / 1000</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
