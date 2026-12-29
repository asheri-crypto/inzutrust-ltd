import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, requireSuperAdmin } from "@/lib/server/auth";
import { loadAdminOverview } from "@/lib/server/admin-data";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireSuperAdmin(auth);
    const overview = await loadAdminOverview();
    return NextResponse.json(overview);
  } catch (error) {
    return handleRouteError(error);
  }
}
