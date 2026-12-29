"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useAppContext } from "@/context/AppContext";
import { statusTranslationKey } from "@/lib/ui-labels";
import {
  ESCROW_STATUSES,
  getEscrowRecords,
  ownerReliabilityBadge,
  saveEscrowStatus,
  type EscrowRecord,
  type EscrowStatus,
} from "@/lib/escrow";
import { formatRwf, type LeaseRow } from "@/lib/data";
import { ErrorBanner } from "@/components/ProductionUI";

const STATUS_KEYS: Record<EscrowStatus, "escrow.heldActive" | "escrow.pendingInspection" | "escrow.refundedFull"> = {
  "Held Active": "escrow.heldActive",
  "Pending Move-Out Inspection": "escrow.pendingInspection",
  "Refunded in Full": "escrow.refundedFull",
};

export function EscrowTracker({ leases }: { leases: LeaseRow[] }) {
  const { t, activeUser, role } = useAppContext();
  const effectiveRole = role === "owner" ? "owner" : "tenant";
  const [records, setRecords] = useState<EscrowRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    const result = await getEscrowRecords();
    setRecords(result.rows);
    setError(result.error);
  };

  const update = async (lease: LeaseRow, status: EscrowStatus) => {
    if (!activeUser) return;
    setBusy(true);
    setError(null);
    const result = await saveEscrowStatus({
      lease_id: lease.id,
      owner_id: lease.owner_id,
      tenant_id: lease.tenant_id,
      deposit_rwf: lease.deposit_rwf,
      status,
      note:
        status === "Refunded in Full"
          ? t("ui.escrow.noteRefunded")
          : status === "Pending Move-Out Inspection"
            ? effectiveRole === "tenant"
              ? t("ui.escrow.noteInspectionTenant")
              : t("ui.escrow.noteInspectionOwner")
            : t("ui.escrow.noteHeld"),
    });
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice(t("escrow.saved"));
    await refresh();
  };

  useEffect(() => {
    let active = true;
    void getEscrowRecords().then((result) => {
      if (!active) return;
      setRecords(result.rows);
      setError(result.error);
    });
    return () => { active = false; };
  }, [activeUser?.id, leases.length]);

  const badge = ownerReliabilityBadge(records);
  const visibleRecords = records.filter((r) => leases.some((l) => l.id === r.lease_id));

  return (
    <section className="executive-card mt-6 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[0.64rem] uppercase tracking-[0.2em] text-champagne">
            {t("ui.escrow.eyebrow")}
          </p>
          <h2 className="mt-1 font-display text-lg font-bold text-ink">{t("escrow.title")}</h2>
          <p className="mt-1 text-xs text-ink-muted">{t("escrow.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-emerald-trust/40 bg-accent-soft/60 px-3.5 py-2">
          <ShieldCheck className="h-4 w-4 text-emerald-trust" />
          <div>
            <p className="text-[0.62rem] uppercase tracking-wider text-ink-muted">{t("escrow.reliability")}</p>
            <p className="text-xs font-bold text-emerald-trust">{badge.label} · {badge.score}%</p>
          </div>
        </div>
      </div>

      {error && <div className="mt-4"><ErrorBanner message={error} onRetry={() => void refresh()} /></div>}
      {notice && <p className="mt-3 text-xs font-semibold text-emerald-trust">{notice}</p>}

      {!leases.length ? (
        <p className="mt-5 text-sm text-ink-muted">{t("empty.leases")}</p>
      ) : (
        <div className="mt-5 space-y-3">
          {leases.map((lease) => {
            const record = visibleRecords.find((r) => r.lease_id === lease.id);
            const currentStatus = record?.status ?? "Held Active";
            return (
              <div key={lease.id} className="rounded-xl border border-line bg-surface-muted/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-bold text-ink">{lease.lease_ref} · {t(statusTranslationKey(lease.status))}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {t("ui.escrow.depositStatus", { amount: formatRwf(record?.deposit_rwf ?? lease.deposit_rwf) })} {" "}
                      <strong className="text-emerald-trust">{t(STATUS_KEYS[currentStatus])}</strong>
                    </p>
                    {record?.note && <p className="mt-1 text-[0.7rem] text-ink-muted">{record.note}</p>}
                  </div>
                  {effectiveRole === "owner" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {ESCROW_STATUSES.map((status) => (
                        <button
                          key={status}
                          type="button"
                          disabled={busy || currentStatus === status}
                          onClick={() => void update(lease, status)}
                          className={`rounded-lg border px-2.5 py-1.5 text-[0.68rem] font-semibold transition-colors ${
                            currentStatus === status
                              ? "border-emerald-trust bg-emerald-trust text-white"
                              : "border-line bg-surface text-ink-muted hover:border-emerald-trust/60"
                          }`}
                        >
                          {t(STATUS_KEYS[status])}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div>
                      {currentStatus !== "Pending Move-Out Inspection" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void update(lease, "Pending Move-Out Inspection")}
                          className="rounded-lg border border-champagne/50 bg-gold-soft/40 px-3 py-1.5 text-[0.68rem] font-semibold text-champagne"
                        >
                          {t("ui.escrow.requestInspection")}
                        </button>
                      ) : (
                        <span className="text-[0.68rem] font-semibold text-champagne">{t("ui.escrow.awaitingInspection")}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
