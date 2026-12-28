import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError } from "@/lib/server/auth";
import { getNotificationsForUser, markNotificationsRead } from "@/lib/server/notify";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const { notifications } = await getNotificationsForUser(user.id);
    const unreadCount = notifications.filter((n) => n.status === "unread").length;
    return NextResponse.json({ notifications, unreadCount });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const body = (await req.json().catch(() => ({}))) as { ids?: string[] };
    await markNotificationsRead(user.id, Array.isArray(body.ids) ? body.ids : undefined);
    const { notifications } = await getNotificationsForUser(user.id);
    return NextResponse.json({ ok: true, notifications });
  } catch (error) {
    return handleRouteError(error);
  }
}
