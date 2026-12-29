import { NextResponse } from "next/server";
import type { LeaseRow } from "@/lib/data";
import { authenticateRequest, handleRouteError, HttpError } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { notifyUser } from "@/lib/server/notify";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { user, role } = await authenticateRequest(req);
    const body = (await req.json()) as { lease_id?: string };
    if (!body.lease_id) throw new HttpError(400, "Lease ID is required.");

    const db = getServerSupabase();
    const { data } = await db.from("leases").select("*").eq("id", body.lease_id).maybeSingle();
    if (!data) throw new HttpError(404, "Lease not found.");
    const lease = data as LeaseRow;

    const now = new Date().toISOString();
    const patch: Record<string, unknown> = {};
    if (lease.tenant_id === user.id) {
      if (lease.tenant_signed_at) return NextResponse.json({ lease, message: "You have already signed this lease." });
      patch.tenant_signed_at = now;
    } else if (lease.owner_id === user.id) {
      if (lease.owner_signed_at) return NextResponse.json({ lease, message: "You have already signed this lease." });
      patch.owner_signed_at = now;
    } else {
      throw new HttpError(403, "Only the tenant or landlord named on this lease can sign it.");
    }

    const { data: updated, error } = await db.from("leases").update(patch).eq("id", lease.id).select("*").single();
    if (error || !updated) throw new HttpError(500, error?.message ?? "Could not record signature.");

    const otherParty = lease.tenant_id === user.id ? lease.owner_id : lease.tenant_id;
    await notifyUser({
      userId: otherParty,
      title: "Lease signature recorded",
      body: `${user.full_name} signed lease ${lease.lease_ref}. Open Lease & Checklist to download the signed PDF.`,
      title_key: "ui.notif.leaseSigned.title",
      body_key: "ui.notif.leaseSigned.body",
      vars: { name: user.full_name, lease: lease.lease_ref },
      type: "lease_signed",
      href: "/checklist",
      dedupeKey: `lease-signed-${lease.id}-${role}-${now.slice(0, 10)}`,
    });

    return NextResponse.json({ lease: updated as LeaseRow });
  } catch (error) {
    return handleRouteError(error);
  }
}
