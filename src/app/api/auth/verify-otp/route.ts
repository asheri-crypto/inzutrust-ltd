import { NextResponse } from "next/server";
import { executiveRole, userRole, type UserRow } from "@/lib/data";
import { isValidRwandaPhone } from "@/lib/identity";
import { clientIp, enforceRateLimit, handleRouteError, HttpError } from "@/lib/server/auth";
import { issueSessionToken } from "@/lib/server/config";
import { verifyOtpCode } from "@/lib/server/otp";
import { ensureTrustScore } from "@/lib/server/trust";
import { findUserByPhone } from "@/lib/server/users";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    enforceRateLimit(`otp-ver:${clientIp(req)}`, 40, 10 * 60_000);
    const body = (await req.json()) as { phone?: string; code?: string };
    const phone = body.phone ?? "";
    const code = body.code ?? "";
    if (!isValidRwandaPhone(phone)) throw new HttpError(400, "Enter a valid Rwandan phone number (+250 7XX XXX XXX).");

    await verifyOtpCode(phone, code);

    const user = (await findUserByPhone(phone)) as UserRow | null;
    if (!user) throw new HttpError(404, "No account found for this phone number. Please register first.");

    const role = executiveRole(user) ?? userRole(user);
    const score = await ensureTrustScore(user.id);
    const { token, expiresAt } = issueSessionToken(user.id);

    return NextResponse.json({
      session: {
        token,
        expiresAt,
        userId: user.id,
        role,
        fullName: user.full_name,
        phone: user.phone,
        ownerInviteCode: user.owner_invite_code,
      },
      user,
      score,
      role,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
