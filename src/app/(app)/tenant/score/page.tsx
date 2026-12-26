"use client";

import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import {
  DisputeIcon,
  HeatmapIcon,
  ReceiptSealIcon,
  ScoreGaugeIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { useAppContext } from "@/context/AppContext";
import { createTicket, getScoreOverride } from "@/lib/store";
import type { TranslationKey } from "@/lib/i18n";

interface Pillar {
  key: "punctuality" | "delay" | "full" | "lease";
  nameKey: TranslationKey;
  descKey: TranslationKey;
  weight: number;
  icon: (props: { size?: number; className?: string }) => React.ReactElement;
}

const PILLARS: Pillar[] = [
  {
    key: "punctuality",
    nameKey: "score.pillar1",
    descKey: "score.pillar1Desc",
    weight: 40,
    icon: ScoreGaugeIcon,
  },
  {
    key: "delay",
    nameKey: "score.pillar2",
    descKey: "score.pillar2Desc",
    weight: 25,
    icon: HeatmapIcon,
  },
  {
    key: "full",
    nameKey: "score.pillar3",
    descKey: "score.pillar3Desc",
    weight: 25,
    icon: ReceiptSealIcon,
  },
  {
    key: "lease",
    nameKey: "score.pillar4",
    descKey: "score.pillar4Desc",
    weight: 10,
    icon: VerifiedSealIcon,
  },
];

const REASONS: { value: string; key: TranslationKey }[] = [
  { value: "incorrect_payment", key: "score.reasonPayment" },
  { value: "incorrect_late", key: "score.reasonLate" },
  { value: "identity_mismatch", key: "score.reasonIdentity" },
  { value: "other", key: "score.reasonOther" },
];

type Values = Record<Pillar["key"], number>;

export default function TenantScorePage() {
  const { t, tenantUser } = useAppContext();
  const currentScore = getScoreOverride(tenantUser.id) ?? tenantUser.score;

  // Baseline pillar values reconstructed from the verified score.
  const baseline: Values = useMemo(() => {
    const base = Math.max(0, Math.min(100, currentScore / 10));
    return {
      punctuality: Math.min(100, Math.round(base + 2)),
      delay: Math.min(100, Math.round(base + 1)),
      full: Math.min(100, Math.round(base)),
      lease: Math.min(100, Math.round(base + 3)),
    };
  }, [currentScore]);

  const [values, setValues] = useState<Values>(baseline);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [evidence, setEvidence] = useState("");
  const [disputeError, setDisputeError] = useState("");
  const [ticketId, setTicketId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const simulated = useMemo(
    () =>
      Math.round(
        PILLARS.reduce((sum, p) => sum + (values[p.key] / 100) * p.weight, 0) * 10,
      ),
    [values],
  );
  const delta = simulated - currentScore;

  const submitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason || !details.trim()) {
      setDisputeError(t("score.disputeRequired"));
      return;
    }
    setDisputeError("");
    setSubmitting(true);
    try {
      const { ticket } = await createTicket({
        user_id: tenantUser.id,
        reason,
        details: details.trim(),
        evidence: evidence.trim(),
      });
      setTicketId(ticket.id);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.2em] text-emerald-trust">
            {t("score.eyebrow")}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <ScoreGaugeIcon size={24} />
            </span>
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl">
              {t("score.title")}
            </h1>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t("score.subtitle")}</p>
        </div>
        <div className="executive-card flex items-center gap-4 px-5 py-3">
          <div>
            <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-ink-muted">
              {t("score.currentScore")}
            </p>
            <p className="kpi-number text-2xl text-emerald-trust">{currentScore}</p>
          </div>
          <span className="rounded-full bg-gold-soft px-2.5 py-1 font-mono text-[0.68rem] font-semibold text-champagne">
            / 1000 · {tenantUser.tier}
          </span>
        </div>
      </div>

      {/* 4 objective pillars */}
      <section className="executive-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="card-heading text-ink">{t("score.pillars")}</h2>
          <span className="font-mono text-xs font-semibold text-emerald-trust">100% = 1000 pts</span>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.key}
                className="rounded-2xl border border-line bg-canvas p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
                      <Icon size={21} />
                    </span>
                    <div>
                      <h3 className="font-display text-base font-bold text-ink">
                        {t(pillar.nameKey)}
                      </h3>
                      <p className="text-xs text-ink-muted">{t(pillar.descKey)}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-gold-soft px-2.5 py-1 font-mono text-sm font-bold text-champagne">
                    {pillar.weight}%
                  </span>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-trust to-[#0D9488]/60"
                    style={{ width: `${values[pillar.key]}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between font-mono text-[0.68rem] text-ink-muted">
                  <span>{t("score.weight")}: {pillar.weight}%</span>
                  <span>{(values[pillar.key] / 100) * pillar.weight * 10} / {pillar.weight * 10} pts</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive What-If Score Simulator + Dispute */}
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="executive-card p-6">
          <h2 className="card-heading text-ink">{t("score.simulator")}</h2>
          <p className="mt-1.5 text-sm text-ink-muted">{t("score.simulatorDesc")}</p>

          <div className="mt-5 space-y-5">
            {PILLARS.map((pillar) => (
              <label key={pillar.key} className="block">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink">
                  <span>{t(pillar.nameKey)} ({pillar.weight}%)</span>
                  <span className="font-mono text-emerald-trust">{values[pillar.key]}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={values[pillar.key]}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [pillar.key]: Number(e.target.value) }))
                  }
                  className="mt-2 w-full accent-[#0D9488]"
                  aria-label={`${t(pillar.nameKey)} ${t("score.weight")} ${pillar.weight}%`}
                />
              </label>
            ))}
          </div>

          <div className="mt-6 rounded-2xl bg-obsidian p-5 text-white">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-slate-400">
                  {t("score.simulatedScore")}
                </p>
                <p className="kpi-number mt-1 text-[#5EEAD4]">{simulated}</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-slate-400">
                  {t("score.delta")}
                </p>
                <p
                  className={`font-display text-2xl font-extrabold ${
                    delta > 0 ? "text-[#5EEAD4]" : delta < 0 ? "text-[#FCD34D]" : "text-slate-300"
                  }`}
                >
                  {delta > 0 ? "+" : ""}{delta} pts
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => setValues(baseline)}
                className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                {t("score.reset")}
              </button>
              <button
                type="button"
                onClick={() =>
                  setValues({ punctuality: 42, delay: 55, full: 60, lease: 95 })
                }
                className="rounded-lg border border-champagne/60 bg-champagne/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-champagne/25"
              >
                {t("score.missedPayment")}
              </button>
              <button
                type="button"
                onClick={() => setValues({ punctuality: 100, delay: 100, full: 100, lease: 100 })}
                className="rounded-lg border border-emerald-trust/60 bg-emerald-trust/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-trust/25"
              >
                {t("score.perfectYear")}
              </button>
            </div>
          </div>
        </section>

        <aside className="executive-card flex flex-col justify-between p-6">
          <div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gold-soft text-champagne">
              <DisputeIcon size={24} />
            </span>
            <h2 className="card-heading mt-4 text-ink">{t("score.dispute")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {t("score.disputeDesc")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setTicketId("");
              setDisputeError("");
              setDisputeOpen(true);
            }}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-champagne px-4 py-3 text-sm font-semibold text-white hover:bg-[#B45309]"
          >
            <DisputeIcon size={18} />
            {t("score.disputeTitle")}
          </button>
        </aside>
      </div>

      {/* Dispute Record Modal */}
      {disputeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("score.disputeTitle")}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-onyx/75 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDisputeOpen(false);
          }}
        >
          <div className="executive-card w-full max-w-lg p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-soft text-champagne">
                  <DisputeIcon size={22} />
                </span>
                <h2 className="font-display text-lg font-bold text-ink">
                  {t("score.disputeTitle")}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDisputeOpen(false)}
                aria-label={t("common.close")}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {ticketId ? (
              <div className="mt-6 rounded-2xl border border-emerald-trust/40 bg-accent-soft/40 p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-trust">
                  <Check className="h-4 w-4" />
                  {t("score.disputeSuccess")}
                </div>
                <p className="mt-2 text-sm text-ink-muted">{t("score.disputeSuccessBody")}</p>
                <p className="mt-3 font-mono text-xs font-bold text-ink">
                  {t("score.disputeTicket")}: {ticketId}
                </p>
                <button
                  type="button"
                  onClick={() => setDisputeOpen(false)}
                  className="mt-4 rounded-xl bg-obsidian px-4 py-2 text-xs font-semibold text-white"
                >
                  {t("common.close")}
                </button>
              </div>
            ) : (
              <form onSubmit={submitDispute} className="mt-5 space-y-4">
                <label className="block">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("score.disputeReason")}
                  </span>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-emerald-trust"
                  >
                    <option value="">{t("score.disputeSelectReason")}</option>
                    {REASONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {t(item.key)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("score.disputeDetails")}
                  </span>
                  <textarea
                    rows={3}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-emerald-trust"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("score.disputeEvidence")}
                  </span>
                  <input
                    value={evidence}
                    onChange={(e) => setEvidence(e.target.value)}
                    placeholder="INZ-2026-104982"
                    className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3 py-2.5 font-mono text-sm text-ink outline-none focus:border-emerald-trust"
                  />
                </label>
                {disputeError && (
                  <p role="alert" className="text-xs font-semibold text-champagne">
                    {disputeError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDisputeOpen(false)}
                    className="rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink"
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-champagne px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {t("score.disputeSubmit")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
