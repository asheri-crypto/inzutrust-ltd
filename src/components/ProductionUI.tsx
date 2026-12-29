"use client";

import type { ReactNode } from "react";
import { useAppContext } from "@/context/AppContext";
import { localizeServerError } from "@/lib/server-error-i18n";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.2em] text-emerald-trust">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl">
          {title}
        </h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div className="executive-card flex items-center justify-center gap-3 p-10 text-sm text-ink-muted">
      <Loader2 className="h-5 w-5 animate-spin text-emerald-trust" />
      {label}
    </div>
  );
}

export function ErrorBanner({ message, onRetry, title }: { message: string; onRetry?: () => void; title?: string }) {
  const { t, language } = useAppContext();
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-champagne/50 bg-gold-soft/60 px-4 py-3 text-sm text-champagne">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-semibold">{title ?? t("ui.common.notice")}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{localizeServerError(message, language)}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-champagne/50 bg-surface px-3 py-1.5 text-xs font-semibold text-ink"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t("ui.common.retry")}
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="executive-card flex flex-col items-center justify-center p-8 text-center sm:p-10">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-emerald-trust">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M12 3 3 7.5 12 12l9-4.5L12 3Z" />
          <path d="m3 12 9 4.5 9-4.5" />
          <path d="m3 16.5 9 4.5 9-4.5" />
        </svg>
      </div>
      <h2 className="mt-4 font-display text-lg font-bold text-ink">{title}</h2>
      {body && <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  accent = "emerald",
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: "emerald" | "gold" | "neutral";
}) {
  const color =
    accent === "gold" ? "text-champagne" : accent === "neutral" ? "text-ink" : "text-emerald-trust";
  return (
    <div className="executive-card p-4 sm:p-5">
      <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-muted">{label}</p>
      <p className={`mt-2 font-display text-xl font-extrabold sm:text-2xl ${color}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}
