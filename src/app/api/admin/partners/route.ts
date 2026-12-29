import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, HttpError, requireSuperAdmin } from "@/lib/server/auth";
import { setPartnerVerification } from "@/lib/server/admin-data";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireSuperAdmin(auth);
    const body = (await req.json()) as { institutionId?: string; verified?: boolean };
    if (!body.institutionId || typeof body.verified !== "boolean") {
      throw new HttpError(400, "Institution ID and verified flag are required.");
    }
    const result = await setPartnerVerification({
      institutionId: body.institutionId,
      verified: body.verified,
      actorName: auth.user.full_name,
    });
    if (result.error) throw new HttpError(400, result.error);
    return NextResponse.json({ partner: result.partner });
  } catch (error) {
    return handleRouteError(error);
  }
}
