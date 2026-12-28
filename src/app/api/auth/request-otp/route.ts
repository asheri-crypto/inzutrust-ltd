import { NextResponse } from "next/server";
import { isValidRwandaPhone } from "@/lib/identity";
import { clientIp, enforceRateLimit, handleRouteError, HttpError } from "@/lib/server/auth";
import { createAndSendOtp } from "@/lib/server/otp";
import { findUserByPhone } from "@/lib/server/users";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    enforceRateLimit(`otp-req:${clientIp(req)}`, 30, 10 * 60_000);
    const body = (await req.json()) as { phone?: string; purpose?: string };
    const phone = body.phone ?? "";
    if (!isValidRwandaPhone(phone)) throw new HttpError(400, "Enter a valid Rwandan phone number (+250 7XX XXX XXX).");

    if (body.purpose !== "register") {
      const existing = await findUserByPhone(phone);
      if (!existing) {
        throw new HttpError(404, "No account found for this phone number. Please register a new account first.");
      }
    }

    const result = await createAndSendOtp(phone);
    return NextResponse.json({
      ok: true,
      phone: result.phone,
      delivery: result.delivery,
      sandbox: result.sandbox,
      provider: result.provider,
      ...(result.sandbox && result.devCode ? { devCode: result.devCode } : {}),
      expiresAt: result.expiresAt,
      message: result.sandbox
        ? "SMS gateway credentials are not configured on the server. Sandbox mode is active: use the verification code shown below to complete login."
        : "A 6-digit verification code has been sent to your phone by SMS.",
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
