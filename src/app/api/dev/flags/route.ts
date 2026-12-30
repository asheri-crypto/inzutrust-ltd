import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, HttpError, requireExecutive } from "@/lib/server/auth";
import { loadFeatureFlags, setFeatureFlag, type FeatureFlagKey } from "@/lib/server/feature-flags";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireExecutive(auth);
    const state = await loadFeatureFlags();
    return NextResponse.json(state);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireExecutive(auth);
    const body = (await req.json()) as { flag_key?: string; is_enabled?: boolean };
    if (!body.flag_key || typeof body.is_enabled !== "boolean") {
      throw new HttpError(400, "flag_key and is_enabled are required.");
    }
    const result = await setFeatureFlag(body.flag_key as FeatureFlagKey, body.is_enabled);
    if (result.error) throw new HttpError(400, result.error);
    return NextResponse.json({ flag: result.flag });
  } catch (error) {
    return handleRouteError(error);
  }
}
