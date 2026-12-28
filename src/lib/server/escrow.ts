import type { LeaseRow } from "@/lib/data";
import { getServerSupabase } from "@/lib/server/config";
import { findDoc, insertDoc, listDocs, updateDoc } from "@/lib/server/store";

export type EscrowStatus = "Held Active" | "Pending Move-Out Inspection" | "Refunded in Full";

export const ESCROW_STATUSES: EscrowStatus[] = [
  "Held Active",
  "Pending Move-Out Inspection",
  "Refunded in Full",
];

export interface EscrowRecordData {
  lease_id: string;
  owner_id: string;
  tenant_id: string;
  deposit_rwf: number;
  note: string;
  actor_label?: string;
  updated_at: string;
}

export interface ServerEscrowRecord {
  id: string;
  lease_id: string;
  owner_id: string;
  tenant_id: string;
  deposit_rwf: number;
  status: EscrowStatus;
  note: string;
  updated_at: string;
}

export async function upsertEscrowRecord(input: {
  lease_id: string;
  owner_id: string;
  tenant_id: string;
  deposit_rwf: number;
  status: EscrowStatus;
  note: string;
  actorLabel?: string;
}): Promise<ServerEscrowRecord> {
  const now = new Date().toISOString();
  const existing = await findDoc<EscrowRecordData>("escrow", input.lease_id);
  const data: EscrowRecordData & Record<string, unknown> = {
    lease_id: input.lease_id,
    owner_id: input.owner_id,
    tenant_id: input.tenant_id,
    deposit_rwf: input.deposit_rwf,
    note: input.note,
    actor_label: input.actorLabel,
    updated_at: now,
  };
  let recordId = existing?.id ?? input.lease_id;
  if (existing) {
    await updateDoc<EscrowRecordData & Record<string, unknown>>("escrow", existing.id, {
      status: input.status,
      data,
    });
  } else {
    const { doc } = await insertDoc<EscrowRecordData & Record<string, unknown>>({
      collection: "escrow",
      userId: input.owner_id,
      ref: input.lease_id,
      status: input.status,
      data,
    });
    if (doc) recordId = doc.id;
  }
  return {
    id: recordId,
    lease_id: input.lease_id,
    owner_id: input.owner_id,
    tenant_id: input.tenant_id,
    deposit_rwf: input.deposit_rwf,
    status: input.status,
    note: input.note,
    updated_at: now,
  };
}

export async function listEscrowForLeases(leases: LeaseRow[]): Promise<ServerEscrowRecord[]> {
  if (!leases.length) return [];
  const leaseIds = new Set(leases.map((l) => l.id));
  const { docs } = await listDocs<EscrowRecordData>("escrow", { limit: 2000 });
  const byLease = new Map<string, ServerEscrowRecord>();

  for (const d of docs) {
    const leaseId = String(d.data.lease_id ?? d.ref ?? "");
    if (!leaseIds.has(leaseId)) continue;
    const status = (ESCROW_STATUSES.includes(d.status as EscrowStatus) ? d.status : "Held Active") as EscrowStatus;
    byLease.set(leaseId, {
      id: d.id,
      lease_id: leaseId,
      owner_id: d.data.owner_id || d.user_id,
      tenant_id: d.data.tenant_id,
      deposit_rwf: Number(d.data.deposit_rwf) || 0,
      status,
      note: d.data.note ?? "",
      updated_at: d.data.updated_at || d.created_at,
    });
  }

  // Synthesize default Held Active records for leases with no escrow row yet.
  const result: ServerEscrowRecord[] = [];
  for (const l of leases) {
    const found = byLease.get(l.id);
    if (found) {
      result.push(found);
    } else {
      result.push({
        id: l.id,
        lease_id: l.id,
        owner_id: l.owner_id,
        tenant_id: l.tenant_id,
        deposit_rwf: Number(l.deposit_rwf) || 0,
        status: "Held Active",
        note: "Security deposit recorded on lease.",
        updated_at: l.created_at,
      });
    }
  }

  // Also surface legacy rows if any were stored under old schema (best-effort, never errors).
  try {
    const db = getServerSupabase();
    const { data: legacy } = await db
      .from("support_tickets")
      .select("*")
      .eq("category", "deposit_escrow")
      .limit(200);
    for (const row of legacy ?? []) {
      const subject = String(row.subject ?? "") as EscrowStatus;
      if (!ESCROW_STATUSES.includes(subject)) continue;
      try {
        const parsed = JSON.parse(String(row.description ?? "{}")) as { lease_id?: string; deposit_rwf?: number; note?: string; updated_at?: string };
        if (!parsed.lease_id || !leaseIds.has(parsed.lease_id) || byLease.has(parsed.lease_id)) continue;
        const lease = leases.find((l) => l.id === parsed.lease_id)!;
        result.push({
          id: row.id,
          lease_id: parsed.lease_id,
          owner_id: lease.owner_id,
          tenant_id: lease.tenant_id,
          deposit_rwf: Number(parsed.deposit_rwf ?? lease.deposit_rwf) || 0,
          status: subject,
          note: parsed.note ?? "",
          updated_at: parsed.updated_at ?? row.created_at,
        });
      } catch {
        // skip malformed legacy row
      }
    }
  } catch {
    // ignore legacy lookup failure
  }

  return result;
}
