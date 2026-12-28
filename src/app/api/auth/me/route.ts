import { NextResponse } from "next/server";
import type { UserRow } from "@/lib/data";
import { authenticateRequest, handleRouteError } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { ensureTrustScore } from "@/lib/server/trust";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { user, role } = await authenticateRequest(req);
    const score = await ensureTrustScore(user.id);
    return NextResponse.json({ user, role, score });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const body = (await req.json()) as Partial<Pick<UserRow, "preferred_lang" | "theme_mode" | "text_size" | "email">>;
    const patch: Record<string, unknown> = {};
    if (body.preferred_lang && ["kiny", "eng", "fre", "kisw", "en", "fr", "rw", "sw"].includes(body.preferred_lang)) {
      patch.preferred_lang = body.preferred_lang;
    }
    if (body.theme_mode && ["light", "dark"].includes(body.theme_mode)) patch.theme_mode = body.theme_mode;
    if (body.text_size && ["normal", "large", "extraLarge"].includes(body.text_size)) patch.text_size = body.text_size;
    if (typeof body.email === "string") patch.email = body.email.trim() || null;
    if (!Object.keys(patch).length) return NextResponse.json({ user });
    const { data, error } = await getServerSupabase().from("users").update(patch).eq("id", user.id).select("*").maybeSingle();
    if (error) return handleRouteError(new Error(error.message));
    return NextResponse.json({ user: (data as UserRow) ?? user });
  } catch (error) {
    return handleRouteError(error);
  }
}
