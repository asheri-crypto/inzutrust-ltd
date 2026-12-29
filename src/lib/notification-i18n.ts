import { translate, type Language, type TranslationKey } from "@/lib/i18n";
import { localizeServerError } from "@/lib/server-error-i18n";

export interface LocalizableNotification {
  title: string;
  body: string;
  status?: string;
  title_key?: TranslationKey;
  body_key?: TranslationKey;
  vars?: Record<string, string>;
}

/** Renders a stored notification (English canonical + optional i18n keys) in the user's language. */
export function localizeNotification(n: LocalizableNotification, language: Language): { title: string; body: string } {
  const title = n.title_key ? translate(language, n.title_key, n.vars) : localizeServerError(n.title, language);
  let body = n.body_key ? translate(language, n.body_key, n.vars) : localizeServerError(n.body, language);
  if (n.status) {
    const statusKey: TranslationKey = n.status.toLowerCase() === "unread" ? "ui.status.unread" : "ui.status.read";
    body += translate(language, "ui.notif.statusSuffix", { status: translate(language, statusKey) });
  }
  return { title, body };
}
