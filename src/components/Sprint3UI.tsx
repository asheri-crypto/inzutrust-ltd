"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";

export const S3 = {
  btnPrimary:
    "inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0B7F75] disabled:cursor-not-allowed disabled:opacity-50",
  btnDark:
    "inline-flex items-center justify-center gap-2 rounded-xl bg-obsidian px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:opacity-50",
  btnSecondary:
    "inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:border-emerald-trust/60 disabled:opacity-50",
  input:
    "w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-emerald-trust focus:outline-none",
  label: "mb-1.5 block text-xs font-semibold text-ink",
  hint: "mt-1 text-[0.7rem] text-ink-muted",
  th: "px-3 py-3 text-left font-mono text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-ink-muted",
  td: "px-3 py-3 text-xs text-ink align-middle",
  tabActive: "bg-emerald-trust text-white",
  tabIdle: "bg-surface-muted text-ink-muted hover:text-ink",
} as const;

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <p className="font-mono text-[0.66rem] font-semibold uppercase tracking-[0.2em] text-emerald-trust">
          {eyebrow}
        </p>
        <h1 className="card-heading mt-2 text-ink">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  sub,
  icon,
  accent = "emerald",
}: {
  label: string;
  value: string;
  sub?: string;
  icon: ReactNode;
  accent?: "emerald" | "gold" | "obsidian";
}) {
  const tone =
    accent === "gold"
      ? "bg-gold-soft text-champagne"
      : accent === "obsidian"
        ? "bg-obsidian/10 text-obsidian dark:bg-white/10 dark:text-white"
        : "bg-accent-soft text-emerald-trust";
  return (
    <div className="executive-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[0.72rem] font-semibold text-ink-muted">{label}</p>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          {icon}
        </span>
      </div>
      <p className="mt-3 font-display text-2xl font-extrabold tracking-[-0.02em] text-ink tabular-nums sm:text-[1.7rem]">
        {value}
      </p>
      {sub && <p className="mt-1 text-[0.7rem] text-ink-muted">{sub}</p>}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "emerald" | "gold" | "red" | "neutral";
}) {
  const toneClass =
    tone === "emerald"
      ? "border-emerald-trust/40 bg-accent-soft/60 text-emerald-trust"
      : tone === "gold"
        ? "border-champagne/40 bg-gold-soft/60 text-champagne"
        : tone === "red"
          ? "border-red-400/40 bg-red-500/10 text-red-600 dark:text-red-400"
          : "border-line bg-surface-muted text-ink-muted";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[0.62rem] font-semibold uppercase tracking-wider ${toneClass}`}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className={S3.label}>{label}</span>
      {children}
      {hint && <span className={S3.hint}>{hint}</span>}
    </label>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`executive-card max-h-[90vh] w-full overflow-y-auto ${
          wide ? "max-w-3xl" : "max-w-xl"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line bg-surface-muted/60 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
            {subtitle && <p className="mt-1 text-xs text-ink-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/** Pure CSS/SVG vertical bar chart — no chart runtime or data-saver weight. */
export function BarChart({
  labels,
  values,
  formatValue,
  height = 180,
  accent = "#0D9488",
}: {
  labels: string[];
  values: number[];
  formatValue?: (value: number) => string;
  height?: number;
  accent?: string;
}) {
  const max = Math.max(1, ...values);
  return (
    <div className="decorative">
      <div className="flex items-end gap-2 overflow-x-auto pb-2" style={{ height }}>
        {values.map((value, index) => {
          const pct = Math.max(3, (value / max) * 100);
          return (
            <div key={`${labels[index]}-${index}`} className="flex min-w-[2.4rem] flex-1 flex-col items-center gap-1.5">
              <span className="font-mono text-[0.58rem] text-ink-muted">
                {value > 0 ? formatValue ? formatValue(value) : value : ""}
              </span>
              <div className="flex w-full flex-1 items-end">
                <div
                  className="w-full rounded-t-md transition-all"
                  style={{
                    height: `${pct}%`,
                    background: `linear-gradient(180deg, ${accent} 0%, ${accent}99 100%)`,
                  }}
                  title={`${labels[index]}: ${formatValue ? formatValue(value) : value}`}
                />
              </div>
              <span className="whitespace-nowrap font-mono text-[0.58rem] text-ink-muted">
                {labels[index]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-surface-muted/40 px-4 py-8 text-center text-xs text-ink-muted">
      {children}
    </div>
  );
}
