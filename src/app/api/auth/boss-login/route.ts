import { NextResponse } from "next/server";
import { executiveRole } from "@/lib/data";
import {
  authenticateRequest,
  clientIp,
  clearFailures,
  enforceFailureBudget,
  enforceRateLimit,
  handleRouteError,
  HttpError,
  recordFailure,
  requireSuperAdmin,
} from "@/lib/server/auth";
import { issueBossChallengeToken, issueSessionToken, verifyBossChallengeToken } from "@/lib/server/config";
import { BOSS_PHONE, BOSS_USER_ID, rotateBossPassphrase, verifyBossPassphrase } from "@/lib/server/executive-auth";
import { createAndSendOtp, verifyOtpCode } from "@/lib/server/otp";
import { ensureTrustScore } from "@/lib/server/trust";
import { findUserByPhone } from "@/lib/server/users";

export const dynamic = "force-dynamic";

/** Private Managing Director sign-in: personal executive passphrase + phone OTP, then HMAC session. */
export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    enforceRateLimit(`boss-login:${ip}`, 20, 10 * 60_000);
    const body = (await req.json()) as { step?: string; login_id?: string; passphrase?: string; challenge?: string; code?: string };

    if (body.step === "passphrase") {
      enforceFailureBudget(`boss-passphrase-fail:${ip}`, 6, 10 * 60_000);
      const verified = await verifyBossPassphrase(String(body.login_id ?? ""), String(body.passphrase ?? ""));
      if (!verified) {
        recordFailure(`boss-passphrase-fail:${ip}`, 10 * 60_000);
        throw new HttpError(401, "Invalid executive ID or passphrase.");
      }
      clearFailures(`boss-passphrase-fail:${ip}`);
      const otp = await createAndSendOtp(BOSS_PHONE, 10);
      return NextResponse.json({
        ok: true,
        step: "otp",
        challenge: issueBossChallengeToken(verified.user.id),
        phone: otp.phone,
        sandbox: otp.sandbox,
        provider: otp.provider,
        ...(otp.sandbox && otp.devCode ? { devCode: otp.devCode } : {}),
        message: otp.sandbox
          ? "SMS gateway is in sandbox mode; use the displayed 6-digit verification code to finish signing in."
          : "A 6-digit verification code has been sent to the Managing Director's phone.",
      });
    }

    if (body.step === "otp") {
      enforceFailureBudget(`boss-otp-fail:${ip}`, 8, 10 * 60_000);
      const challenge = verifyBossChallengeToken(String(body.challenge ?? ""));
      if (!challenge || challenge.userId !== BOSS_USER_ID) {
        throw new HttpError(401, "Executive passphrase verification expired. Please start again.");
      }
      const code = String(body.code ?? "").replace(/\D/g, "");
      if (code.length !== 6) throw new HttpError(400, "Enter the 6-digit verification code.");
      try {
        await verifyOtpCode(BOSS_PHONE, code);
      } catch (e) {
        recordFailure(`boss-otp-fail:${ip}`, 10 * 60_000);
        throw e;
      }
      const user = await findUserByPhone(BOSS_PHONE);
      if (!user || user.id !== BOSS_USER_ID || executiveRole(user) !== "super_admin") {
        throw new HttpError(403, "This private sign-in is restricted to the Managing Director account.");
      }
      clearFailures(`boss-otp-fail:${ip}`);
      const score = await ensureTrustScore(user.id);
      const { token, expiresAt } = issueSessionToken(user.id, 7);
      return NextResponse.json({
        ok: true,
        session: {
          token,
          expiresAt,
          userId: user.id,
          role: "super_admin",
          fullName: user.full_name,
          phone: user.phone,
          ownerInviteCode: user.owner_invite_code,
        },
        user,
        score,
        role: "super_admin",
      });
    }

    throw new HttpError(400, "Invalid executive sign-in step.");
  } catch (error) {
    return handleRouteError(error);
  }
}

/** Lets the signed-in Managing Director rotate their personal passphrase without a redeploy. */
export async function PATCH(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireSuperAdmin(auth);
    if (auth.user.id !== BOSS_USER_ID) {
      throw new HttpError(403, "Only the Managing Director account can change this passphrase.");
    }
    enforceRateLimit(`boss-rotate:${clientIp(req)}`, 8, 10 * 60_000);
    const body = (await req.json()) as { current_passphrase?: string; new_passphrase?: string };
    const result = await rotateBossPassphrase(
      String(body.current_passphrase ?? ""),
      String(body.new_passphrase ?? ""),
    );
    if (!result.ok) throw new HttpError(400, result.error ?? "Could not update executive passphrase.");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
