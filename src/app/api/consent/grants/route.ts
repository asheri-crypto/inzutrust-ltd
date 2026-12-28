import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, HttpError } from "@/lib/server/auth";
import { createConsentGrant, listConsentGrants } from "@/lib/server/consent";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const grants = await listConsentGrants(user.id);
    return NextResponse.json({ grants });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const body = (await req.json().catch(() => ({}))) as { label?: string; ttlMinutes?: number; maxUses?: number };
    const grant = await createConsentGrant({
      tenantId: user.id,
      label: body.label?.trim() || "Verification partner",
      ttlMinutes: body.ttlMinutes ?? 60,
      maxUses: Math.min(50, Math.max(1, Number(body.maxUses) || 5)),
    });
    if (!grant) throw new HttpError(500, "Could not create consent code.");
    return NextResponse.json({
      ...grant,
      code: grant.code,
      message: "Share this 6-digit PIN only with the landlord or institution you authorize. It expires automatically.",
    }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
