"use client";

import Link from "next/link";
import { Clock3 } from "lucide-react";
import { useAppContext } from "@/context/AppContext";
import { getDueCountdown, type LeaseRow } from "@/lib/data";

export function GraceCountdownBanner({ lease }: { lease?: LeaseRow | null }) {
  const { t, language } = useAppContext();
  if (!lease) {
    return (
      <div className="mb-5 rounded-xl border border-line bg-surface-muted/60 px-4 py-3 text-xs text-ink-muted">
        {t("countdown.noLease")}
      </div>
    );
  }

  const state = getDueCountdown(lease);
  const locale = { kiny: "rw", eng: "en-GB", fre: "fr-FR", kisw: "sw-TZ" }[language] ?? "en-GB";
  const dueLabel = state.dueDate.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const graceLabel = state.graceEnd.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const days =
    state.phase === "before_due"
      ? state.daysUntilDue
      : state.phase === "grace"
        ? state.daysLeftInGrace
        : state.daysOverdue;
  const phrase =
    state.phase === "before_due"
      ? t("countdown.beforeDue")
      : state.phase === "grace"
        ? t("countdown.grace")
        : t("countdown.overdue");
  const tone =
    state.phase === "before_due"
      ? "border-emerald-trust/40 bg-accent-soft/60 text-emerald-trust"
      : state.phase === "grace"
        ? "border-champagne/50 bg-gold-soft/60 text-champagne"
        : "border-red-500/50 bg-red-500/10 text-red-600 dark:text-red-400";

  return (
    <div className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3.5 ${tone}`}>
      <div className="flex items-start gap-3">
        <Clock3 className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-mono text-[0.64rem] font-bold uppercase tracking-[0.18em]">
            {t("countdown.title")}
          </p>
          <p className="mt-1 font-display text-base font-extrabold">
            {days} {phrase}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {t("countdown.dueOn")} {dueLabel} · {t("countdown.graceUntil")} {graceLabel}
          </p>
        </div>
      </div>
      {state.phase !== "before_due" && (
        <Link
          href="/tenant/pay"
          className="inline-flex items-center rounded-lg bg-emerald-trust px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B7F75]"
        >
          {t("countdown.payNow")}
        </Link>
      )}
    </div>
  );
}
