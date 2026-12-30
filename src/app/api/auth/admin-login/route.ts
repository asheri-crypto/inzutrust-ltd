import { NextResponse } from "next/server";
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
import { issuePersistentSessionToken } from "@/lib/server/config";
import { THE_ADMIN_USER_ID, rotateTheAdminPassword, verifyTheAdminPassword } from "@/lib/server/executive-auth";
import { ensureTrustScore } from "@/lib/server/trust";

export const dynamic = "force-dynamic";

/** Persistent The-admin sign-in: username + password, HMAC session with no expiry until logout. */
export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    enforceRateLimit(`admin-login:${ip}`, 20, 10 * 60_000);
    enforceFailureBudget(`admin-pass-fail:${ip}`, 8, 10 * 60_000);
    const body = (await req.json()) as { username?: string; password?: string };

    const verified = await verifyTheAdminPassword(String(body.username ?? ""), String(body.password ?? ""));
    if (!verified) {
      recordFailure(`admin-pass-fail:${ip}`, 10 * 60_000);
      throw new HttpError(401, "Invalid admin username or password.");
    }
    clearFailures(`admin-pass-fail:${ip}`);

    const score = await ensureTrustScore(verified.user.id);
    const { token, expiresAt } = issuePersistentSessionToken(verified.user.id);
    return NextResponse.json({
      ok: true,
      persistent: true,
      session: {
        token,
        expiresAt,
        userId: verified.user.id,
        role: "super_admin",
        fullName: verified.user.full_name,
        phone: verified.user.phone,
        ownerInviteCode: verified.user.owner_invite_code,
      },
      user: verified.user,
      score,
      role: "super_admin",
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

/** Lets the signed-in executive rotate The-admin's password without a redeploy. */
export async function PATCH(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireSuperAdmin(auth);
    if (auth.user.id !== THE_ADMIN_USER_ID) {
      throw new HttpError(403, "Only The-admin can change this password.");
    }
    enforceRateLimit(`admin-rotate:${clientIp(req)}`, 8, 10 * 60_000);
    const body = (await req.json()) as { current_password?: string; new_password?: string };
    const result = await rotateTheAdminPassword(
      String(body.current_password ?? ""),
      String(body.new_password ?? ""),
    );
    if (!result.ok) throw new HttpError(400, result.error ?? "Could not update admin password.");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
