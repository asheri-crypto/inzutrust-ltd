import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, HttpError, requireDeveloper } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { ROADMAP_STAGES, type RoadmapStage } from "@/lib/server/dev-data";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateRequest(req);
    requireDeveloper(auth);
    const { id } = await context.params;
    if (!id) throw new HttpError(400, "Ticket ID is required.");
    const body = (await req.json()) as { roadmap_stage?: string; admin_reply?: string };

    const patch: Record<string, unknown> = {};
    if (body.roadmap_stage !== undefined) {
      if (!(ROADMAP_STAGES as readonly string[]).includes(body.roadmap_stage)) {
        throw new HttpError(400, "Invalid roadmap stage.");
      }
      patch.roadmap_stage = body.roadmap_stage as RoadmapStage;
    }
    if (body.admin_reply !== undefined) {
      if (typeof body.admin_reply !== "string") throw new HttpError(400, "Developer response must be text.");
      patch.admin_reply = body.admin_reply.trim().slice(0, 4000) || null;
    }
    if (!Object.keys(patch).length) throw new HttpError(400, "No changes supplied.");

    const { data, error } = await getServerSupabase()
      .from("support_tickets")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new HttpError(500, error.message);
    if (!data) throw new HttpError(404, "Feedback item not found.");
    return NextResponse.json({ ticket: data });
  } catch (error) {
    return handleRouteError(error);
  }
}
