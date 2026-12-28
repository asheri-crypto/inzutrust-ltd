"use client";

import { MessageCircle, MessageSquare } from "lucide-react";
import { useAppContext } from "@/context/AppContext";
import type { TranslationKey } from "@/lib/i18n";

export function ShareLinks({
  kind,
  code,
  url,
}: {
  kind: "invite" | "consent";
  code: string;
  url?: string;
}) {
  const { t } = useAppContext();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const fallbackUrl = kind === "invite" ? `${origin}/kyc?mode=register` : `${origin}/verify/${encodeURIComponent(code)}`;
  const shareUrl = url ?? fallbackUrl;
  const templateKey: TranslationKey =
    kind === "invite" ? "share.inviteMessage" : "share.consentMessage";
  const message = t(templateKey)
    .replace("{code}", code)
    .replace("{url}", shareUrl);
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(message)}`;
  const smsHref = `sms:?body=${encodeURIComponent(message)}`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 py-2 text-xs font-semibold text-[#063B1E] hover:opacity-90"
      >
        <MessageCircle className="h-3.5 w-3.5" />
        {t("share.whatsapp")}
      </a>
      <a
        href={smsHref}
        className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:border-emerald-trust/60"
      >
        <MessageSquare className="h-3.5 w-3.5 text-emerald-trust" />
        {t("share.sms")}
      </a>
    </div>
  );
}
