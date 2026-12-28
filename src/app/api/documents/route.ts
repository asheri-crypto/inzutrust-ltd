import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, HttpError } from "@/lib/server/auth";
import { insertDoc, listDocs } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const body = (await req.json()) as { code?: string; kind?: string; payload?: Record<string, unknown> };
    const code = (body.code ?? "").trim();
    if (!code || code.length > 64) throw new HttpError(400, "Document verification code is required.");
    await insertDoc({
      collection: "document",
      userId: user.id,
      ref: code,
      status: "issued",
      data: {
        ...(body.payload ?? {}),
        kind: body.kind || String(body.payload?.kind ?? "report"),
        issued_by_name: user.full_name,
        issued_by_id: user.id,
      },
    });
    return NextResponse.json({ ok: true, code }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function GET(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const { docs } = await listDocs("document", { userId: user.id, limit: 100 });
    return NextResponse.json({ documents: docs });
  } catch (error) {
    return handleRouteError(error);
  }
}
