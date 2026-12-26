import { getSupabase, isSupabasePermissionError, markSupabaseDegraded } from "@/lib/supabase";
import { DEFAULT_DEMO_USER_ID, DEMO_USERS } from "@/lib/demo-data";

const KEYS = {
  invites: "inzutrust:invites",
  payments: "inzutrust:payments",
  tickets: "inzutrust:tickets",
  scores: "inzutrust:scoreOverrides",
  demoAlerts: "inzutrust:demoAlerts",
} as const;

export interface InviteRecord {
  token: string;
  owner_id: string;
  owner_name: string;
  owner_phone: string;
  tenant_name: string;
  national_id: string;
  phone: string;
  unit: string;
  monthly_rent_rwf: number;
  created_at: string;
  status: "pending" | "registered";
  registered_at?: string;
  otp_code?: string;
  source?: "seed" | "owner";
}

export interface PaymentRecord {
  code: string;
  user_id: string;
  tenant_name: string;
  owner_name: string;
  base_rent_rwf: number;
  service_charge_rwf: number;
  verification_fee_rwf: number;
  amount_rwf: number;
  payment_type: "full" | "partial";
  method: "momo" | "airtel" | "bank" | "ussd";
  phone: string;
  month: string;
  created_at: string;
  status: "verified";
  synced?: boolean;
}

export interface SupportTicket {
  id: string;
  user_id: string;
  reason: string;
  details: string;
  evidence: string;
  created_at: string;
  status: "open";
  synced?: boolean;
}

export const VERIFICATION_FEE_RWF = 2000;
export const SERVICE_CHARGE_RWF = 15000;
export const DEMO_INVITE_TOKEN = "INV-909-CLAU";

function readList<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, rows: T[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    // Storage unavailable — Supabase remains the source of truth when configured.
  }
}

function randomDigits(length: number) {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += Math.floor(Math.random() * 10).toString();
  }
  return out;
}

export function makeInviteToken(name: string, existingCount: number) {
  const surname = name.trim().split(/\s+/).pop() ?? "TEN";
  const letters = surname.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "TEN";
  const existing = new Set(getInvites().map((i) => i.token.toUpperCase()));
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const number = String(900 + existingCount * 7 + attempt * 13 + Math.floor(Math.random() * 6));
    const token = `INV-${number}-${letters}`;
    if (!existing.has(token)) return token;
  }
  return `INV-${900 + existingCount * 7 + randomDigits(4)}-${letters}`;
}

export function makeReceiptCode() {
  const year = new Date().getFullYear();
  const existing = new Set(getPayments().map((p) => p.code.toUpperCase()));
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = `INZ-${year}-${randomDigits(6)}`;
    if (!existing.has(code)) return code;
  }
  return `INZ-${year}-${randomDigits(8)}`;
}

export function makeTicketId() {
  return `TKT-${new Date().getFullYear()}-${randomDigits(5)}`;
}

export function makeOtpCode() {
  return randomDigits(6);
}

/** Seed invitation used by the Demo Bar link: inzutrust.rw/invite/INV-909-CLAU */
export function getSeedInvite(): InviteRecord {
  const jcm = DEMO_USERS[0];
  const pn = DEMO_USERS[3];
  return {
    token: DEMO_INVITE_TOKEN,
    owner_id: pn.id,
    owner_name: pn.full_name,
    owner_phone: pn.phone,
    tenant_name: jcm.full_name,
    national_id: "1970419890034280",
    phone: jcm.phone,
    unit: "KG7-KACYIRU-A12",
    monthly_rent_rwf: jcm.monthly_amount_rwf,
    created_at: "2026-12-20T09:15:00.000Z",
    status: "pending",
    otp_code: "849210",
    source: "seed",
  };
}

/** 12 months of verified rent entries for the lead demo tenant. */
export function getSeedPayments(): PaymentRecord[] {
  const months = [
    "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06",
    "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12",
  ];
  const statuses: Array<"full" | "partial"> = [
    "full", "full", "full", "partial", "full", "full",
    "full", "full", "full", "full", "full", "full",
  ];
  const owner = DEMO_USERS[3].full_name;
  const tenant = DEMO_USERS[0].full_name;

  return months.map((month, index) => {
    const partial = statuses[index] === "partial";
    const base = 450000;
    const service = 15000;
    const amount = partial ? 230000 : base + service + VERIFICATION_FEE_RWF;
    return {
      code: index === 11 ? "INZ-2026-104982" : `INZ-2026-${String(104900 + index)}`,
      user_id: DEFAULT_DEMO_USER_ID,
      tenant_name: tenant,
      owner_name: owner,
      base_rent_rwf: base,
      service_charge_rwf: service,
      verification_fee_rwf: VERIFICATION_FEE_RWF,
      amount_rwf: amount,
      payment_type: partial ? "partial" : "full",
      method: index % 4 === 0 ? "bank" : index % 3 === 0 ? "airtel" : "momo",
      phone: DEMO_USERS[0].phone,
      month,
      created_at: `${month}-0${(index % 3) + 2}T09:${String(10 + index).padStart(2, "0")}:00.000Z`,
      status: "verified",
      synced: true,
    };
  });
}

function mergeById<T>(seed: T[], stored: T[], idOf: (row: T) => string): T[] {
  const map = new Map<string, T>();
  for (const row of seed) map.set(idOf(row), row);
  for (const row of stored) map.set(idOf(row), row);
  return [...map.values()];
}

export function getInvites(): InviteRecord[] {
  return mergeById([getSeedInvite()], readList<InviteRecord>(KEYS.invites), (i) => i.token.toUpperCase());
}

export function getInvite(token: string): InviteRecord | undefined {
  const upper = token.trim().toUpperCase();
  return getInvites().find((invite) => invite.token.toUpperCase() === upper);
}

export function saveInvite(invite: InviteRecord): InviteRecord {
  const normalized: InviteRecord = { ...invite, token: invite.token.toUpperCase() };
  const stored = readList<InviteRecord>(KEYS.invites).filter(
    (row) => row.token.toUpperCase() !== normalized.token,
  );
  writeList(KEYS.invites, [normalized, ...stored]);

  const client = getSupabase();
  if (client) {
    void Promise.resolve(
      client.from("invites").insert({
        token: normalized.token,
        owner_id: normalized.owner_id,
        owner_name: normalized.owner_name,
        tenant_name: normalized.tenant_name,
        national_id: normalized.national_id,
        phone: normalized.phone,
        unit: normalized.unit,
        monthly_rent_rwf: normalized.monthly_rent_rwf,
        status: normalized.status,
      }),
    )
      .then((result) => {
        if (isSupabasePermissionError((result as { error?: unknown })?.error)) {
          markSupabaseDegraded();
        }
      })
      .catch((error) => {
        if (isSupabasePermissionError(error)) markSupabaseDegraded();
      });
  }
  return normalized;
}

export function completeInviteRegistration(token: string, otpCode?: string): InviteRecord | undefined {
  const invite = getInvite(token);
  if (!invite) return undefined;
  const updated: InviteRecord = {
    ...invite,
    status: "registered",
    registered_at: new Date().toISOString(),
    otp_code: otpCode ?? invite.otp_code,
  };
  return saveInvite(updated);
}

export function getPayments(): PaymentRecord[] {
  return mergeById(getSeedPayments(), readList<PaymentRecord>(KEYS.payments), (p) =>
    p.code.toUpperCase(),
  ).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function getReceiptByCode(code: string): PaymentRecord | undefined {
  const upper = code.trim().toUpperCase();
  return getPayments().find((p) => p.code.toUpperCase() === upper);
}

export interface DemoAlert {
  id: string;
  kind: "overdue" | "payment";
  title: string;
  detail: string;
  user_id: string;
  tenant_name: string;
  amount_rwf: number;
  days_late: number;
  score_delta: number;
  reference: string;
  created_at: string;
}

export interface CreatePaymentInput {
  user_id: string;
  tenant_name: string;
  owner_name: string;
  base_rent_rwf: number;
  service_charge_rwf: number;
  amount_rwf: number;
  payment_type: "full" | "partial";
  method: "momo" | "airtel" | "bank" | "ussd";
  phone: string;
  created_at?: string;
}

export async function createPayment(input: CreatePaymentInput): Promise<{
  payment: PaymentRecord;
  synced: boolean;
}> {
  const createdAt = input.created_at ?? new Date().toISOString();
  const payment: PaymentRecord = {
    ...input,
    code: makeReceiptCode(),
    verification_fee_rwf: VERIFICATION_FEE_RWF,
    month: createdAt.slice(0, 7),
    created_at: createdAt,
    status: "verified",
    synced: false,
  };

  const stored = readList<PaymentRecord>(KEYS.payments);
  writeList(KEYS.payments, [payment, ...stored]);

  // Insert into Supabase `payments` and refresh `trust_scores` when anon permissions permit.
  let synced = false;
  const client = getSupabase();
  if (client) {
    try {
      const insert = await client.from("payments").insert({
        receipt_code: payment.code,
        user_id: payment.user_id,
        tenant_name: payment.tenant_name,
        owner_name: payment.owner_name,
        base_rent_rwf: payment.base_rent_rwf,
        service_charge_rwf: payment.service_charge_rwf,
        verification_fee_rwf: payment.verification_fee_rwf,
        amount_rwf: payment.amount_rwf,
        payment_type: payment.payment_type,
        method: payment.method,
        phone: payment.phone,
        status: "verified",
        created_at: payment.created_at,
      });
      if (isSupabasePermissionError(insert.error)) {
        markSupabaseDegraded();
      } else if (!insert.error) {
        synced = true;
        payment.synced = true;
        writeList(KEYS.payments, [payment, ...stored]);
        await Promise.resolve(
          client.from("trust_scores")
            .update({
              last_payment_at: payment.created_at,
              last_payment_type: payment.payment_type,
              updated_at: payment.created_at,
            })
            .eq("user_id", payment.user_id),
        ).catch(() => undefined);
      }
    } catch (error) {
      if (isSupabasePermissionError(error)) markSupabaseDegraded();
      // Local ledger remains available when RLS blocks anon writes.
    }
  }

  return { payment, synced };
}

export function getDemoAlerts(): DemoAlert[] {
  return readList<DemoAlert>(KEYS.demoAlerts).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

export function saveDemoAlert(alert: Omit<DemoAlert, "id" | "created_at">): DemoAlert {
  const row: DemoAlert = {
    ...alert,
    id: `ALR-${new Date().getFullYear()}-${randomDigits(6)}`,
    created_at: new Date().toISOString(),
  };
  writeList(KEYS.demoAlerts, [row, ...getDemoAlerts()].slice(0, 20));
  return row;
}

export function getTickets(userId?: string): SupportTicket[] {
  const rows = readList<SupportTicket>(KEYS.tickets);
  return userId ? rows.filter((row) => row.user_id === userId) : rows;
}

export async function createTicket(input: Omit<SupportTicket, "id" | "created_at" | "status">): Promise<{
  ticket: SupportTicket;
  synced: boolean;
}> {
  const ticket: SupportTicket = {
    ...input,
    id: makeTicketId(),
    created_at: new Date().toISOString(),
    status: "open",
    synced: false,
  };
  writeList(KEYS.tickets, [ticket, ...readList<SupportTicket>(KEYS.tickets)]);

  let synced = false;
  const client = getSupabase();
  if (client) {
    try {
      const insert = await client.from("support_tickets").insert({
        ticket_id: ticket.id,
        user_id: ticket.user_id,
        reason: ticket.reason,
        details: ticket.details,
        evidence: ticket.evidence,
        status: "open",
        created_at: ticket.created_at,
      });
      if (isSupabasePermissionError(insert.error)) {
        markSupabaseDegraded();
      } else if (!insert.error) {
        synced = true;
        ticket.synced = true;
        writeList(KEYS.tickets, [ticket, ...getTickets().filter((t) => t.id !== ticket.id)]);
      }
    } catch (error) {
      if (isSupabasePermissionError(error)) markSupabaseDegraded();
      // Keep the local audit record when Supabase denies anon writes.
    }
  }
  return { ticket, synced };
}

export function getScoreOverrides(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEYS.scores) ?? "{}") as Record<string, number>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function getScoreOverride(userId: string): number | undefined {
  const value = getScoreOverrides()[userId];
  return typeof value === "number" ? value : undefined;
}

export function setScoreOverride(userId: string, score: number) {
  if (typeof window === "undefined") return;
  try {
    const map = JSON.parse(window.localStorage.getItem(KEYS.scores) ?? "{}") as Record<string, number>;
    map[userId] = score;
    window.localStorage.setItem(KEYS.scores, JSON.stringify(map));
  } catch {
    // Ignore storage errors.
  }
}

export function formatRwf(amount: number) {
  return `RWF ${Math.round(amount).toLocaleString("en-US")}`;
}
