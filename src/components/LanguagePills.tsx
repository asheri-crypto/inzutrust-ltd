"use client";

import { LANGUAGES, type Language } from "@/lib/i18n";
import { useAppContext } from "@/context/AppContext";

interface LanguagePillsProps {
  compact?: boolean;
  className?: string;
}

export function LanguagePills({ compact = false, className = "" }: LanguagePillsProps) {
  const { language, setLanguage, t } = useAppContext();

  return (
    <div
      role="group"
      aria-label={t("lang.label")}
      className={`flex flex-wrap gap-2 ${className}`}
    >
      {LANGUAGES.map((item) => {
        const active = language === item.code;
        return (
          <button
            key={item.code}
            type="button"
            onClick={() => setLanguage(item.code as Language)}
            aria-pressed={active}
            title={item.native}
            className={`rounded-full border font-medium transition-colors ${
              compact ? "px-2.5 py-1 text-xs" : "px-4 py-2 text-sm"
            } ${
              active
                ? "border-emerald-trust bg-emerald-trust text-white shadow-sm"
                : "border-line bg-surface text-ink-muted hover:border-emerald-trust/60 hover:text-ink"
            }`}
          >
            {compact ? item.short : item.native}
          </button>
        );
      })}
    </div>
  );
}

export default LanguagePills;
