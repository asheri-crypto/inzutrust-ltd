import { NextResponse } from "next/server";
import { isValidRwandaPhone } from "@/lib/identity";
import { authenticateRequest, clientIp, enforceFailureBudget, enforceRateLimit, handleRouteError, HttpError, recordFailure } from "@/lib/server/auth";
import { issueSessionToken } from "@/lib/server/config";
import { createAndSendOtp, verifyOtpCode } from "@/lib/server/otp";
import { findUserByPhone } from "@/lib/server/users";
import { ensureTrustScore } from "@/lib/server/trust";
import { executiveRole, userRole, type UserRow } from "@/lib/data";

export const dynamic = "force-dynamic";

type SwitchTarget = "super_admin" | "developer" | "demo_owner" | "tenant";

const FIXED_PHONES: Partial<Record<SwitchTarget, string>> = {
  super_admin: "+250788000001",
  developer: "+250788000002",
  demo_owner: "+250788900909",
};

async function resolveTarget(authUser: UserRow, target: SwitchTarget): Promise<{ user: UserRow; viewRole?: "tenant" }> {
  const phone = FIXED_PHONES[target] ?? authUser.phone;
  if (!phone || !isValidRwandaPhone(phone)) throw new HttpError(400, "A valid Rwandan phone number is required for role switching.");
  const user = await findUserByPhone(phone);
  if (!user) throw new HttpError(404, "The target role account does not exist in Supabase.");
  if (target === "tenant") {
    const base = executiveRole(user) ?? userRole(user);
    return { user, viewRole: base === "tenant" ? undefined : "tenant" };
  }
  return { user };
}

/** OTP-gated quick role switching for executive demos: request a code, then confirm it to receive a freshly signed session. */
export async function POST(req: Request) {
  try {
    // Only an already authenticated user may initiate switching.
    const current = await authenticateRequest(req);
    enforceRateLimit(`role-switch:${clientIp(req)}`, 24, 10 * 60_000);
    const body = (await req.json()) as { action?: string; target?: string; code?: string };
    const target = body.target as SwitchTarget;
    if (!["super_admin", "developer", "demo_owner", "tenant"].includes(target)) {
      throw new HttpError(400, "Unknown role switch target.");
    }
    const result = await resolveTarget(current.user, target);
    const phone = result.user.phone;

    if (body.action === "request") {
      const otp = await createAndSendOtp(phone);
      return NextResponse.json({
        ok: true,
        target,
        phone: otp.phone,
        fullName: result.user.full_name,
        sandbox: otp.sandbox,
        provider: otp.provider,
        ...(otp.sandbox && otp.devCode ? { devCode: otp.devCode } : {}),
        expiresAt: otp.expiresAt,
        message: otp.sandbox
          ? "SMS gateway is in sandbox mode; use the displayed 6-digit verification code to switch roles."
          : "A 6-digit verification code has been sent to the target account phone.",
      });
    }

    if (body.action === "confirm") {
      const code = String(body.code ?? "").replace(/\D/g, "");
      if (code.length !== 6) throw new HttpError(400, "Enter the 6-digit verification code.");
      enforceFailureBudget(`role-switch-confirm:${clientIp(req)}`, 8, 10 * 60_000);
      try {
        await verifyOtpCode(phone, code);
      } catch (e) {
        recordFailure(`role-switch-confirm:${clientIp(req)}`, 10 * 60_000);
        throw e;
      }
      const score = await ensureTrustScore(result.user.id);
      const issued = issueSessionToken(result.user.id, 7, result.viewRole);
      const role = result.viewRole === "tenant"
        ? "tenant"
        : (executiveRole(result.user) ?? userRole(result.user));
      return NextResponse.json({
        ok: true,
        session: {
          token: issued.token,
          expiresAt: issued.expiresAt,
          userId: result.user.id,
          role,
          fullName: result.user.full_name,
          phone: result.user.phone,
          ownerInviteCode: result.user.owner_invite_code,
        },
        user: result.user,
        score,
        role,
      });
    }

    throw new HttpError(400, "Invalid switch action.");
  } catch (error) {
    return handleRouteError(error);
  }
}
