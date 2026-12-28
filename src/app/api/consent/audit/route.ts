import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError } from "@/lib/server/auth";
import { listDocs } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const { docs } = await listDocs("consent_audit", { userId: user.id, limit: 100 });
    const audit = docs.map((d) => ({
      id: d.id,
      reference: d.ref,
      status: d.status,
      created_at: d.created_at,
      ...d.data,
    }));
    return NextResponse.json({ audit });
  } catch (error) {
    return handleRouteError(error);
  }
}
