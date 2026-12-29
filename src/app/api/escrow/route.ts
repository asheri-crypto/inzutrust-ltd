import { NextResponse } from "next/server";
import type { LeaseRow } from "@/lib/data";
import { authenticateRequest, handleRouteError, HttpError } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { ESCROW_STATUSES, listEscrowForLeases, upsertEscrowRecord, type EscrowStatus } from "@/lib/server/escrow";
import { notifyUser } from "@/lib/server/notify";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { user, role } = await authenticateRequest(req);
    const col = role === "owner" ? "owner_id" : "tenant_id";
    const { data, error } = await getServerSupabase().from("leases").select("*").eq(col, user.id);
    if (error) throw new HttpError(500, error.message);
    const records = await listEscrowForLeases((data ?? []) as LeaseRow[]);
    return NextResponse.json({ records });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: Request) {
  try {
    const { user, role } = await authenticateRequest(req);
    const body = (await req.json()) as {
      lease_id?: string;
      status?: string;
      note?: string;
      deposit_rwf?: number;
    };
    if (!body.lease_id) throw new HttpError(400, "Lease ID is required.");
    if (!ESCROW_STATUSES.includes(body.status as EscrowStatus)) {
      throw new HttpError(400, "Invalid escrow status.");
    }
    const nextStatus = body.status as EscrowStatus;

    const db = getServerSupabase();
    const { data } = await db.from("leases").select("*").eq("id", body.lease_id).maybeSingle();
    if (!data) throw new HttpError(404, "Lease not found.");
    const lease = data as LeaseRow;
    if (lease.owner_id !== user.id && lease.tenant_id !== user.id) {
      throw new HttpError(403, "You are not a party to this lease.");
    }

    // Tenants may request move-out inspection, never mark refunds themselves.
    if (role === "tenant" && nextStatus !== "Pending Move-Out Inspection") {
      throw new HttpError(403, "Tenants can request a move-out inspection; only the landlord can update escrow custody/refund status.");
    }
    if (role === "owner" && body.deposit_rwf !== undefined && Number(body.deposit_rwf) < 0) {
      throw new HttpError(400, "Deposit amount cannot be negative.");
    }

    const existingRecords = await listEscrowForLeases([lease]);
    const current = existingRecords[0];
    const record = await upsertEscrowRecord({
      lease_id: lease.id,
      owner_id: lease.owner_id,
      tenant_id: lease.tenant_id,
      deposit_rwf: role === "owner" && body.deposit_rwf !== undefined ? Math.round(Number(body.deposit_rwf)) : current.deposit_rwf,
      status: nextStatus,
      note: (body.note ?? "").trim() || current.note,
      actorLabel: `${user.full_name} (${role === "owner" ? "Landlord" : "Tenant"})`,
    });

    const counterparty = role === "owner" ? lease.tenant_id : lease.owner_id;
    await notifyUser({
      userId: counterparty,
      title: "Escrow custody updated",
      body: `${user.full_name} updated security deposit (${lease.lease_ref}) to "${record.status}"${record.note ? `: ${record.note}` : "."}`,
      title_key: "ui.notif.escrowUpdated.title",
      body_key: "ui.notif.escrowUpdated.body",
      vars: { name: user.full_name, lease: lease.lease_ref, status: record.status, note: record.note ? `: ${record.note}` : "." },
      type: "escrow_update",
      href: "/checklist",
      dedupeKey: `escrow-${record.lease_id}-${Date.now()}`,
    });

    return NextResponse.json({ record });
  } catch (error) {
    return handleRouteError(error);
  }
}
