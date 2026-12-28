import { canonicalPhoneCompact } from "@/lib/identity";

export interface SmsSendResult {
  sent: boolean;
  provider: "africas_talking" | "twilio" | "webhook" | "none";
  error?: string;
}

export function smsProviderConfigured(): "africas_talking" | "twilio" | "webhook" | "none" {
  if (process.env.AT_API_KEY && process.env.AT_USERNAME) return "africas_talking";
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER) return "twilio";
  if (process.env.SMS_WEBHOOK_URL) return "webhook";
  return "none";
}

/** Sends a real SMS through Africa's Talking, Twilio, or a configured HTTP SMS gateway. */
export async function sendSms(to: string, message: string): Promise<SmsSendResult> {
  const provider = smsProviderConfigured();
  const recipient = canonicalPhoneCompact(to);
  try {
    if (provider === "africas_talking") {
      const params = new URLSearchParams({
        username: process.env.AT_USERNAME!,
        to: recipient,
        message,
      });
      if (process.env.AT_SENDER_ID) params.set("from", process.env.AT_SENDER_ID);
      const res = await fetch("https://api.africastalking.com/version1/messaging", {
        method: "POST",
        headers: {
          apiKey: process.env.AT_API_KEY!,
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });
      const body = (await res.json().catch(() => ({}))) as {
        SMSMessageData?: { Recipients?: { status?: string }[] };
      };
      const status = body.SMSMessageData?.Recipients?.[0]?.status ?? "";
      if (res.ok && (status === "Success" || status === "Sent" || status === "Queued")) {
        return { sent: true, provider };
      }
      return { sent: false, provider, error: status || `Africa's Talking HTTP ${res.status}` };
    }

    if (provider === "twilio") {
      const sid = process.env.TWILIO_ACCOUNT_SID!;
      const token = process.env.TWILIO_AUTH_TOKEN!;
      const params = new URLSearchParams({
        To: recipient,
        From: process.env.TWILIO_FROM_NUMBER!,
        Body: message,
      });
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });
      if (res.ok) return { sent: true, provider };
      const text = await res.text();
      return { sent: false, provider, error: text.slice(0, 200) };
    }

    if (provider === "webhook") {
      const res = await fetch(process.env.SMS_WEBHOOK_URL!, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.SMS_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.SMS_WEBHOOK_TOKEN}` } : {}),
        },
        body: JSON.stringify({ to: recipient, message }),
      });
      return res.ok ? { sent: true, provider } : { sent: false, provider, error: `HTTP ${res.status}` };
    }

    return { sent: false, provider: "none" };
  } catch (e) {
    return { sent: false, provider, error: e instanceof Error ? e.message : "SMS network error" };
  }
}
