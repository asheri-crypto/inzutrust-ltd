import { translate, type Language, type TranslationKey } from "@/lib/i18n";
import { localizeServerError } from "@/lib/server-error-i18n";

/** Maps stored payment method codes to localized UI labels. */
export function paymentMethodTranslationKey(method: string | null | undefined): TranslationKey {
  const m = String(method ?? "").toLowerCase();
  if (m === "airtel" || m === "airtel_money") return "ui.method.airtel_money";
  if (m === "bank" || m === "bank_transfer") return "ui.method.bank";
  return "ui.method.mtn_momo";
}

/** Maps stored lowercase status values to localized badges. */
export function statusTranslationKey(status: string | null | undefined): TranslationKey {
  const s = String(status ?? "").toLowerCase();
  switch (s) {
    case "vacant": return "ui.status.vacant";
    case "occupied": return "ui.status.occupied";
    case "reserved": return "ui.status.reserved";
    case "active": return "ui.status.active";
    case "pending": return "ui.status.pending";
    case "terminated": return "ui.status.terminated";
    case "open": return "ui.status.open";
    case "in_progress": return "ui.status.in_progress";
    case "closed": return "ui.status.closed";
    case "unread": return "ui.status.unread";
    case "read": return "ui.status.read";
    case "verified": return "ui.status.paymentVerified";
    case "rejected": return "ui.status.paymentNotConfirmed";
    default: return "ui.common.pending";
  }
}

/** Maps Help Desk ticket category codes to localized labels. */
export function ticketCategoryTranslationKey(category: string | null | undefined): TranslationKey {
  const c = String(category ?? "").toLowerCase();
  if (c === "payment_issue") return "ui.settings.categoryPayment";
  if (c === "score_dispute") return "ui.settings.categoryScore";
  return "ui.settings.categoryBug";
}

function localizeMethodText(method: string, language: Language): string {
  const m = method.toLowerCase();
  if (m.includes("airtel")) return translate(language, "ui.method.airtel_money");
  if (m.includes("bank")) return translate(language, "ui.method.bank");
  return translate(language, "ui.method.mtn_momo");
}

/**
 * Renders server-generated payment instructions in the user's language without
 * changing the stored English record (used by SMS, PDFs and audits).
 */
export function localizePaymentInstructions(
  instructions: string | null | undefined,
  _meta?: unknown,
  language: Language = "eng",
  t: (key: TranslationKey, vars?: Record<string, string>) => string = (key, vars) => translate(language, key, vars),
): string {
  if (!instructions) return "";
  const text = instructions.trim();
  if (text === "Your payment request for this month is pending landlord confirmation.") {
    return t("ui.owner.pendingInstructions");
  }
  if (text === "Approve the MTN MoMo PIN prompt on your phone. INZUTRUST will automatically confirm payment status with MTN MoMo.") {
    return t("ui.pay.instructionMomo");
  }
  const manual = text.match(
    /^Pay (.+) \(rent \+ service charge (.+) \+ verification fee (.+)\) to your landlord (.+) at (.+) using ([A-Z ]+)\. Quote reference ([A-Z0-9-]+) in the transfer message/i,
  );
  if (manual) {
    return t("ui.pay.instructionManual", {
      total: manual[1],
      rent: manual[2],
      fee: manual[3],
      owner: manual[4],
      phone: manual[5],
      method: localizeMethodText(manual[6], language),
      code: manual[7],
    });
  }
  return localizeServerError(text, language);
}
