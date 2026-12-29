import type { TranslationKey } from "@/lib/i18n";
import { getServerSupabase } from "@/lib/server/config";
import { insertDoc, listDocs, updateDoc } from "@/lib/server/store";
import { sendSms, smsProviderConfigured, type SmsSendResult } from "@/lib/server/sms";

export type NotificationType =
  | "payment_pending"
  | "payment_verified"
  | "payment_rejected"
  | "lease_created"
  | "lease_signed"
  | "escrow_update"
  | "consent_access"
  | "screening_completed"
  | "rent_reminder"
  | "system";

export interface AppNotificationData {
  title: string;
  body: string;
  type: NotificationType;
  href: string;
  recipient_phone?: string;
  sms_sent?: boolean;
  read_at?: string | null;
  title_key?: TranslationKey;
  body_key?: TranslationKey;
  vars?: Record<string, string>;
}

export async function notifyUser(input: {
  userId: string;
  title: string;
  body: string;
  type: NotificationType;
  href: string;
  sendSms?: boolean;
  dedupeKey?: string;
  title_key?: TranslationKey;
  body_key?: TranslationKey;
  vars?: Record<string, string>;
}): Promise<{ sms: SmsSendResult | null }> {
  const db = getServerSupabase();
  const { data: userRow } = await db.from("users").select("phone").eq("id", input.userId).maybeSingle();
  const phone = (userRow?.phone as string | undefined) ?? undefined;

  if (input.dedupeKey) {
    const { docs } = await listDocs<AppNotificationData>("notification", {
      userId: input.userId,
      ref: input.dedupeKey,
      limit: 1,
    });
    if (docs.length) return { sms: null };
  }

  const ref = input.dedupeKey ?? `NTF-${input.userId.slice(0, 8)}-${Date.now()}`;
  let smsResult: SmsSendResult | null = null;
  if (input.sendSms && phone && smsProviderConfigured() !== "none") {
    smsResult = await sendSms(phone, `${input.title} — ${input.body} (INZUTRUST LTD)`);
  }

  await insertDoc<AppNotificationData & Record<string, unknown>>({
    collection: "notification",
    userId: input.userId,
    ref,
    status: "unread",
    data: {
      title: input.title,
      body: input.body,
      type: input.type,
      href: input.href,
      recipient_phone: phone,
      sms_sent: smsResult?.sent ?? false,
      read_at: null,
      ...(input.title_key ? { title_key: input.title_key } : {}),
      ...(input.body_key ? { body_key: input.body_key } : {}),
      ...(input.vars ? { vars: input.vars } : {}),
    },
  });
  return { sms: smsResult };
}

export async function getNotificationsForUser(userId: string) {
  const { docs, error } = await listDocs<AppNotificationData>("notification", { userId, limit: 100 });
  return { notifications: docs.map((d) => ({ id: d.id, ref: d.ref, status: d.status, created_at: d.created_at, ...d.data })), error };
}

export async function markNotificationsRead(userId: string, ids?: string[]) {
  const { docs } = await listDocs<AppNotificationData>("notification", {
    userId,
    status: "unread",
    limit: 200,
  });
  const now = new Date().toISOString();
  for (const doc of docs) {
    if (!ids || ids.includes(doc.id)) {
      await updateDoc<AppNotificationData & Record<string, unknown>>("notification", doc.id, {
        status: "read",
        data: { read_at: now },
      });
    }
  }
}

export async function auditConsentAccess(input: {
  tenantId: string;
  actorLabel: string;
  scope: "screening" | "bank_integrity";
  reference: string;
  consentRef: string;
}) {
  await insertDoc({
    collection: "consent_audit",
    userId: input.tenantId,
    ref: input.reference,
    status: "granted",
    data: {
      actor_label: input.actorLabel,
      scope: input.scope,
      consent_ref: input.consentRef,
      accessed_at: new Date().toISOString(),
    },
  });
}
