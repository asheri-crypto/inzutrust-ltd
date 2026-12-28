import {
  fetchRows,
  insertRow,
  updateRow,
  type SupportTicketRow,
} from "@/lib/data";

export type EscrowStatus = "Held Active" | "Pending Move-Out Inspection" | "Refunded in Full";

export const ESCROW_STATUSES: EscrowStatus[] = [
  "Held Active",
  "Pending Move-Out Inspection",
  "Refunded in Full",
];

export interface EscrowRecord {
  id: string;
  lease_id: string;
  owner_id: string;
  tenant_id: string;
  deposit_rwf: number;
  status: EscrowStatus;
  note: string;
  updated_at: string;
}

interface EscrowPayload {
  lease_id: string;
  owner_id: string;
  tenant_id: string;
  deposit_rwf: number;
  note?: string;
  updated_at?: string;
}

function parseTicket(row: SupportTicketRow): EscrowRecord | null {
  if (row.category !== "deposit_escrow") return null;
  if (!ESCROW_STATUSES.includes(row.subject as EscrowStatus)) return null;
  try {
    const payload = JSON.parse(row.description ?? "{}") as EscrowPayload;
    if (!payload.lease_id) return null;
    return {
      id: row.id,
      lease_id: payload.lease_id,
      owner_id: payload.owner_id ?? row.user_id,
      tenant_id: payload.tenant_id ?? "",
      deposit_rwf: Number(payload.deposit_rwf) || 0,
      status: row.subject as EscrowStatus,
      note: payload.note ?? "",
      updated_at: payload.updated_at ?? row.created_at,
    };
  } catch {
    return null;
  }
}

export async function getEscrowRecords(ownerId?: string): Promise<{ rows: EscrowRecord[]; error: string | null }> {
  const { rows, error } = await fetchRows<SupportTicketRow>("support_tickets", {
    eq: { category: "deposit_escrow" },
    order: ["created_at", { ascending: false }],
  });
  const records = rows.map(parseTicket).filter((r): r is EscrowRecord => r !== null);
  return {
    rows: ownerId ? records.filter((r) => r.owner_id === ownerId) : records,
    error,
  };
}

export async function saveEscrowStatus(input: {
  lease_id: string;
  owner_id: string;
  tenant_id: string;
  deposit_rwf: number;
  status: EscrowStatus;
  note?: string;
  existingId?: string;
}): Promise<{ row: EscrowRecord | null; error: string | null }> {
  const updated_at = new Date().toISOString();
  const payload: EscrowPayload = {
    lease_id: input.lease_id,
    owner_id: input.owner_id,
    tenant_id: input.tenant_id,
    deposit_rwf: input.deposit_rwf,
    note: input.note ?? "",
    updated_at,
  };
  if (input.existingId) {
    const { row, error } = await updateRow<SupportTicketRow>(
      "support_tickets",
      input.existingId,
      { subject: input.status, status: input.status === "Refunded in Full" ? "resolved" : "open", description: JSON.stringify(payload) },
    );
    if (error || !row) return { row: null, error };
    return { row: parseTicket(row), error: null };
  }
  const { row, error } = await insertRow<SupportTicketRow>("support_tickets", {
    user_id: input.owner_id,
    category: "deposit_escrow",
    subject: input.status,
    status: input.status === "Refunded in Full" ? "resolved" : "open",
    description: JSON.stringify(payload),
  });
  if (error || !row) return { row: null, error };
  return { row: parseTicket(row), error: null };
}

/** Auto-updates the owner reliability badge from live escrow custody records. */
export function ownerReliabilityBadge(records: EscrowRecord[]): {
  label: string;
  score: number;
  tone: "emerald" | "gold" | "neutral";
} {
  if (!records.length) return { label: "Verified Escrow Active", score: 100, tone: "emerald" };
  const refunded = records.filter((r) => r.status === "Refunded in Full").length;
  const pending = records.filter((r) => r.status === "Pending Move-Out Inspection").length;
  const score = Math.round(((refunded + (records.length - pending) * 0.5) / records.length) * 100);
  if (pending > 0) return { label: "Inspection Pending", score, tone: "gold" };
  if (refunded === records.length) return { label: "Platinum Reliable", score: 100, tone: "emerald" };
  return { label: "Verified Escrow Active", score, tone: "emerald" };
}
