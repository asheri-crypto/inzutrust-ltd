import { apiFetch } from "@/lib/auth";

export type EscrowStatus = "Held Active" | "Pending Move-Out Inspection" | "Refunded in Full";

export const ESCROW_STATUSES: EscrowStatus[] = [
  "Held Active",
  "Pending Move-Out Inspection",
  "Refunded in Full",
];

export const ESCROW_STATUS_TRANSLATION_KEYS: Record<EscrowStatus, "escrow.heldActive" | "escrow.pendingInspection" | "escrow.refundedFull"> = {
  "Held Active": "escrow.heldActive",
  "Pending Move-Out Inspection": "escrow.pendingInspection",
  "Refunded in Full": "escrow.refundedFull",
};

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

export async function getEscrowRecords(): Promise<{ rows: EscrowRecord[]; error: string | null }> {
  try {
    const res = await apiFetch<{ records: EscrowRecord[] }>("/api/escrow");
    return { rows: res.records, error: null };
  } catch (e) {
    return { rows: [], error: e instanceof Error ? e.message : "Could not load escrow records." };
  }
}

export async function saveEscrowStatus(input: {
  lease_id: string;
  owner_id?: string;
  tenant_id?: string;
  deposit_rwf?: number;
  status: EscrowStatus;
  note?: string;
  existingId?: string;
}): Promise<{ row: EscrowRecord | null; error: string | null }> {
  try {
    const res = await apiFetch<{ record: EscrowRecord }>("/api/escrow", {
      method: "POST",
      body: JSON.stringify({
        lease_id: input.lease_id,
        status: input.status,
        note: input.note,
        deposit_rwf: input.deposit_rwf,
      }),
    });
    return { row: res.record, error: null };
  } catch (e) {
    return { row: null, error: e instanceof Error ? e.message : "Could not update escrow status." };
  }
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
