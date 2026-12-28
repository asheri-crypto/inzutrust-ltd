import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, HttpError } from "@/lib/server/auth";
import { revokeConsentGrant } from "@/lib/server/consent";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const body = (await req.json()) as { id?: string };
    if (!body.id) throw new HttpError(400, "Grant ID is required.");
    const { error } = await revokeConsentGrant(user.id, body.id);
    if (error) throw new HttpError(404, error);
    const grants = await (await import("@/lib/server/consent")).listConsentGrants(user.id);
    return NextResponse.json({ ok: true, grants });
  } catch (error) {
    return handleRouteError(error);
  }
}
