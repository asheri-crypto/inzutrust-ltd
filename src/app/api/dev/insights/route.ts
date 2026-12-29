import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, requireDeveloper } from "@/lib/server/auth";
import { loadDevInsights } from "@/lib/server/dev-data";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireDeveloper(auth);
    const insights = await loadDevInsights();
    return NextResponse.json(insights);
  } catch (error) {
    return handleRouteError(error);
  }
}
