import { canonicalPhoneCompact } from "@/lib/identity";
import { hashSecret, randomNumericCode, randomUuid } from "@/lib/server/config";
import { insertDoc, listDocs, updateDoc } from "@/lib/server/store";
import { sendSms, smsProviderConfigured } from "@/lib/server/sms";
import { HttpError } from "@/lib/server/auth";

export interface OtpDocData {
  code_hash: string;
  salt: string;
  expires_at: string;
  attempts: number;
  phone: string;
}

export async function createAndSendOtp(rawPhone: string, maxRecent = 5): Promise<{
  phone: string;
  delivery: "sms" | "sandbox";
  provider: string;
  sandbox: boolean;
  devCode?: string;
  expiresAt: string;
}> {
  const phone = canonicalPhoneCompact(rawPhone);

  const { docs: recent } = await listDocs<OtpDocData>("otp", { ref: phone, limit: 30 });
  const tenMinAgo = Date.now() - 10 * 60_000;
  const recentCount = recent.filter((d) => new Date(d.created_at).getTime() > tenMinAgo).length;
  if (recentCount >= maxRecent) {
    throw new HttpError(429, "Too many verification code requests. Please wait a few minutes before trying again.");
  }

  // Supersede any previous active OTPs for this phone so only one is valid at a time.
  const { docs: activeDocs } = await listDocs<OtpDocData>("otp", { ref: phone, status: "active", limit: 20 });
  for (const d of activeDocs) {
    await updateDoc("otp", d.id, { status: "superseded" });
  }

  const code = randomNumericCode(6);
  const salt = randomUuid();
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  await insertDoc<OtpDocData & Record<string, unknown>>({
    collection: "otp",
    userId: phone,
    ref: phone,
    status: "active",
    data: {
      code_hash: hashSecret(code, salt),
      salt,
      expires_at: expiresAt,
      attempts: 0,
      phone,
    },
  });

  const provider = smsProviderConfigured();
  if (provider === "none") {
    return {
      phone,
      delivery: "sandbox",
      provider,
      sandbox: true,
      devCode: code,
      expiresAt,
    };
  }

  const sent = await sendSms(phone, `Your INZUTRUST verification code is ${code}. Valid for 10 minutes. Do not share this code.`);
  if (!sent.sent) {
    return {
      phone,
      delivery: "sandbox",
      provider,
      sandbox: true,
      devCode: code,
      expiresAt,
    };
  }

  return { phone, delivery: "sms", provider, sandbox: false, expiresAt };
}

export async function verifyOtpCode(rawPhone: string, rawCode: string): Promise<void> {
  const phone = canonicalPhoneCompact(rawPhone);
  const code = rawCode.replace(/\D/g, "");
  if (code.length !== 6) throw new HttpError(400, "Enter the 6-digit verification code.");

  const { docs } = await listDocs<OtpDocData>("otp", { ref: phone, status: "active", limit: 10 });
  if (!docs.length) {
    throw new HttpError(401, "No active verification code found. Please request a new code.");
  }
  // listDocs sorts newest first.
  const latest = docs[0];
  const d = latest.data;
  if (new Date(d.expires_at).getTime() < Date.now()) {
    await updateDoc("otp", latest.id, { status: "expired" });
    throw new HttpError(401, "Your verification code has expired. Please request a new code.");
  }
  if (hashSecret(code, d.salt) !== d.code_hash) {
    const attempts = (d.attempts ?? 0) + 1;
    await updateDoc("otp", latest.id, {
      status: attempts >= 5 ? "locked" : "active",
      data: { attempts },
    });
    if (attempts >= 5) {
      throw new HttpError(429, "Too many incorrect code attempts. Please request a new verification code.");
    }
    throw new HttpError(401, "Incorrect verification code. Please check and try again.");
  }

  await updateDoc("otp", latest.id, { status: "consumed", data: { consumed_at: new Date().toISOString() } });
}
