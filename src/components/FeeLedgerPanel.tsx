"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { useAppContext } from "@/context/AppContext";
import { buildFeeLedger, recordFeeStatement } from "@/lib/fee-ledger";
import { downloadFeeStatementPdf } from "@/lib/production-pdf";
import { formatRwf } from "@/lib/data";
import { EmptyState, ErrorBanner } from "@/components/ProductionUI";

export function FeeLedgerPanel({
  scope,
  scopeLabel,
}: {
  scope?: { tenant_id?: string; owner_lease_ids?: string[] };
  scopeLabel: string;
}) {
  const { t } = useAppContext();
  const [ledger, setLedger] = useState<Awaited<ReturnType<typeof buildFeeLedger>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const tenantScope = scope?.tenant_id ?? "";

  const load = async () => {
    setBusy(true);
    const result = await buildFeeLedger(tenantScope ? { tenant_id: tenantScope } : undefined);
    setLedger(result);
    setBusy(false);
  };

  useEffect(() => {
    let active = true;
    void buildFeeLedger(tenantScope ? { tenant_id: tenantScope } : undefined).then((result) => {
      if (active) setLedger(result);
    });
    return () => { active = false; };
  }, [tenantScope]);

  const exportStatement = async () => {
    if (!ledger || !ledger.items.length) return;
    setBusy(true);
    const { code, error } = await recordFeeStatement("self", scopeLabel, ledger.items);
    setBusy(false);
    if (error || !code) {
      setNotice(error ?? "Could not issue statement.");
      return;
    }
    await downloadFeeStatementPdf(code, ledger.items, scopeLabel, window.location.origin);
    setNotice(`Fee statement ${code} issued — QR verification live.`);
  };

  return (
    <section className="executive-card mt-6 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[0.64rem] uppercase tracking-[0.2em] text-emerald-trust">
            VERIFIED PLATFORM FEES (SEPARATE FROM RENT)
          </p>
          <h2 className="mt-1 font-display text-lg font-bold text-ink">{t("ledger.title")}</h2>
          <p className="mt-1 text-xs text-ink-muted">{t("ledger.subtitle")} Only verified payments generate rent verification fees.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink hover:border-emerald-trust/60"
          >
            {t("common.retry")}
          </button>
          <button
            type="button"
            disabled={busy || !ledger?.items.length}
            onClick={() => void exportStatement()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {t("ledger.statementPdf")}
          </button>
        </div>
      </div>

      {notice && <p className="mt-3 text-xs text-emerald-trust">{notice}</p>}
      {ledger?.error && <div className="mt-4"><ErrorBanner message={ledger.error} /></div>}

      {!ledger ? (
        <p className="mt-5 text-sm text-ink-muted">{t("common.loading")}…</p>
      ) : !ledger.items.length ? (
        <div className="mt-4">
          <EmptyState title={t("ledger.noFees")} />
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [t("ledger.rentFee"), formatRwf(ledger.rentVerificationTotal)],
              [t("ledger.screeningFee"), formatRwf(ledger.screeningTotal)],
              [t("ledger.bankFee"), formatRwf(ledger.bankIntegrityTotal)],
              [t("ledger.total"), formatRwf(ledger.grandTotal)],
            ].map(([label, value], index) => (
              <div key={label} className="rounded-xl border border-line bg-surface-muted/60 p-3.5">
                <p className="text-[0.68rem] text-ink-muted">{label}</p>
                <p className={`mt-1 font-display text-lg font-extrabold ${index === 3 ? "text-emerald-trust" : "text-ink"}`}>
                  {value}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                  <th className="py-2 pr-3">{t("ledger.date")}</th>
                  <th className="py-2 pr-3">{t("ledger.reference")}</th>
                  <th className="py-2 pr-3">Fee type</th>
                  <th className="py-2 text-right">{t("ledger.amount")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ledger.items.map((item, index) => (
                  <tr key={`${item.reference}-${index}`}>
                    <td className="py-2.5 pr-3 font-mono text-ink-muted">{item.date.slice(0, 10)}</td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-ink">{item.reference}</td>
                    <td className="py-2.5 pr-3 text-ink-muted">{item.category}</td>
                    <td className="py-2.5 text-right font-mono font-bold text-emerald-trust">
                      {formatRwf(item.amount_rwf)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
