import { NextResponse } from "next/server";
import type { LeaseRow } from "@/lib/data";
import { authenticateRequest, handleRouteError, HttpError, requireOwner } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { notifyUser } from "@/lib/server/notify";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireOwner(auth);
    const body = (await req.json()) as { lease_id?: string };
    if (!body.lease_id) throw new HttpError(400, "Lease ID is required.");

    const db = getServerSupabase();
    const { data } = await db.from("leases").select("*").eq("id", body.lease_id).maybeSingle();
    if (!data) throw new HttpError(404, "Lease not found.");
    const lease = data as LeaseRow;
    if (lease.owner_id !== auth.user.id) throw new HttpError(403, "Only the landlord on this lease can terminate it.");

    const { data: updated, error } = await db
      .from("leases")
      .update({ status: "terminated" })
      .eq("id", lease.id)
      .select("*")
      .single();
    if (error || !updated) throw new HttpError(500, error?.message ?? "Could not terminate lease.");

    if (lease.unit_id) await db.from("units").update({ status: "vacant" }).eq("id", lease.unit_id);

    await notifyUser({
      userId: lease.tenant_id,
      title: "Lease terminated by landlord",
      body: `Lease ${lease.lease_ref} has been marked terminated. Open Lease & Checklist to review move-out escrow status.`,
      title_key: "ui.notif.leaseTerminated.title",
      body_key: "ui.notif.leaseTerminated.body",
      vars: { lease: lease.lease_ref },
      type: "lease_signed",
      href: "/checklist",
      dedupeKey: `lease-terminated-${lease.id}-${Date.now()}`,
    });

    return NextResponse.json({ lease: updated as LeaseRow });
  } catch (error) {
    return handleRouteError(error);
  }
}
