import { getServerSupabase, randomUuid } from "@/lib/server/config";

/**
 * Persistent structured record store.
 *
 * Primary path: dedicated Postgres tables (see supabase/migration-production.sql)
 * with columns (id uuid, user_id text, ref text, status text, data jsonb, created_at timestamptz).
 *
 * Zero-SQL fallback path: public.support_tickets rows that obey every live CHECK
 * constraint on that table (category in score_dispute|payment_issue|bug, status in
 * open|resolved, unique ticket_code, nullable user_id FK). The full record and real
 * status live inside a JSON envelope in `description`, and `subject` is prefixed
 * with `SYS:<collection-tag>:` so Help Desk queries never see or mix with them.
 */

export interface StoreDoc<T = Record<string, unknown>> {
  id: string;
  user_id: string;
  ref: string;
  status: string;
  data: T;
  created_at: string;
}

export type CollectionName =
  | "escrow"
  | "fee"
  | "notification"
  | "consent"
  | "consent_audit"
  | "score_event"
  | "otp"
  | "credential"
  | "document"
  | "invite_terms"
  | "payment"
  | "flag"
  | "partner";

const TABLE_MAP: Record<CollectionName, string> = {
  escrow: "escrow_records",
  fee: "platform_fee_entries",
  notification: "app_notifications",
  consent: "consent_grants",
  consent_audit: "consent_audit_logs",
  score_event: "trust_score_events",
  otp: "auth_otp_codes",
  credential: "account_credentials",
  document: "verification_documents",
  invite_terms: "invitation_terms",
  payment: "payment_records",
  flag: "system_feature_flag_snapshots",
  partner: "partner_verification_records",
};

const TAG_MAP: Record<CollectionName, string> = {
  escrow: "escrow",
  fee: "fee",
  notification: "notif",
  consent: "consent",
  consent_audit: "caudit",
  score_event: "sevent",
  otp: "otp",
  credential: "cred",
  document: "doc",
  invite_terms: "invt",
  payment: "pay",
  flag: "flag",
  partner: "partner",
};

const unavailableTables = new Set<string>();

function isFallbackPrefix(row: { subject?: string | null }, tag: string): boolean {
  return Boolean(row.subject && row.subject.startsWith(`SYS:${tag}:`));
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const msg = error.message ?? "";
  return (
    code === "PGRST205" ||
    code === "PGRST204" ||
    code === "42P01" ||
    code === "42703" ||
    code === "42501" ||
    msg.includes("Could not find the table") ||
    msg.includes("schema cache")
  );
}

export interface ListOptions<T> {
  userId?: string;
  ref?: string;
  status?: string | string[];
  limit?: number;
  where?: (doc: StoreDoc<T>) => boolean;
}

interface RawRow {
  id: string;
  user_id: string | null;
  status: string;
  subject?: string | null;
  ref?: string | null;
  category?: string;
  description?: string | null;
  data?: Record<string, unknown> | null;
  created_at: string;
}

interface Envelope<T> {
  __env: 1;
  ref: string;
  userId: string;
  status: string;
  createdAt: string;
  data: T;
}

function toDoc<T>(row: RawRow, dedicated: boolean, tag?: string): StoreDoc<T> | null {
  if (dedicated) {
    if (row.status === "deleted") return null;
    return {
      id: row.id,
      user_id: row.user_id ?? "",
      ref: row.ref ?? "",
      status: row.status,
      data: (row.data ?? {}) as T,
      created_at: row.created_at,
    };
  }
  if (tag && !isFallbackPrefix(row, tag)) return null;
  try {
    const parsed = JSON.parse(row.description ?? "{}") as Partial<Envelope<T>> & Record<string, unknown>;
    if (parsed && parsed.__env === 1) {
      if (parsed.status === "deleted") return null;
      return {
        id: row.id,
        user_id: String(parsed.userId ?? ""),
        ref: String(parsed.ref ?? ""),
        status: String(parsed.status ?? "active"),
        data: (parsed.data ?? {}) as T,
        created_at: parsed.createdAt || row.created_at,
      };
    }
    // Backward compatibility with plain JSON payloads from pre-envelope rows.
    if (row.status === "deleted") return null;
    const subject = row.subject ?? "";
    const idx = subject.indexOf(":");
    return {
      id: row.id,
      user_id: row.user_id ?? "",
      ref: idx > 0 ? subject.slice(idx + 1) : subject,
      status: row.status,
      data: parsed as T,
      created_at: row.created_at,
    };
  } catch {
    return null;
  }
}

export async function listDocs<T = Record<string, unknown>>(
  collection: CollectionName,
  options: ListOptions<T> = {},
): Promise<{ docs: StoreDoc<T>[]; error: string | null }> {
  const db = getServerSupabase();
  const table = TABLE_MAP[collection];
  const tag = TAG_MAP[collection];
  const dedicated = !unavailableTables.has(table);
  const statuses = options.status
    ? Array.isArray(options.status)
      ? options.status
      : [options.status]
    : null;
  const limit = options.limit ?? 1000;

  try {
    let query = db.from(dedicated ? table : "support_tickets").select("*");

    if (dedicated) {
      query = query.order("created_at", { ascending: false }).limit(Math.min(Math.max(limit, 100), 5000));
      if (options.userId) query = query.eq("user_id", options.userId);
      if (options.ref) query = query.eq("ref", options.ref);
      if (statuses) query = query.in("status", statuses);
      query = query.neq("status", "deleted");
    } else {
      query = query.order("created_at", { ascending: false }).limit(3000);
      if (options.ref) {
        query = query.eq("subject", `SYS:${tag}:${options.ref}`);
      } else {
        query = query.like("subject", `SYS:${tag}:*`);
      }
    }

    const { data, error } = await query;
    if (error) {
      if (dedicated && isMissingTableError(error)) {
        unavailableTables.add(table);
        return listDocs<T>(collection, options);
      }
      return { docs: [], error: error.message };
    }

    const docs = ((data ?? []) as unknown as RawRow[])
      .map((row) => toDoc<T>(row, dedicated, tag))
      .filter((d): d is StoreDoc<T> => d !== null)
      .filter((d) => (dedicated || !options.userId ? true : d.user_id === options.userId))
      .filter((d) => (statuses ? statuses.includes(d.status) : true))
      .filter((d) => (options.ref ? d.ref === options.ref : true))
      .filter((d) => (options.where ? options.where(d) : true))
      .slice(0, limit);
    return { docs, error: null };
  } catch (e) {
    return { docs: [], error: e instanceof Error ? e.message : "Store query failed" };
  }
}

export async function findDoc<T = Record<string, unknown>>(
  collection: CollectionName,
  ref: string,
): Promise<StoreDoc<T> | null> {
  const { docs } = await listDocs<T>(collection, { ref, limit: 5 });
  return docs.find((d) => d.ref === ref) ?? docs[0] ?? null;
}

export async function insertDoc<T extends Record<string, unknown>>(input: {
  collection: CollectionName;
  userId: string;
  ref: string;
  status: string;
  data: T;
}): Promise<{ doc: StoreDoc<T> | null; error: string | null }> {
  const db = getServerSupabase();
  const table = TABLE_MAP[input.collection];
  const tag = TAG_MAP[input.collection];
  const dedicated = !unavailableTables.has(table);
  const now = new Date().toISOString();

  try {
    const envelope: Envelope<T> = {
      __env: 1,
      ref: input.ref,
      userId: input.userId,
      status: input.status,
      createdAt: now,
      data: input.data,
    };
    const payload = dedicated
      ? { user_id: input.userId, ref: input.ref, status: input.status, data: input.data }
      : {
          user_id: null,
          ticket_code: `SYS-${randomUuid().replace(/-/g, "").slice(0, 28)}`,
          category: "payment_issue",
          subject: `SYS:${tag}:${input.ref}`,
          status: "open",
          description: JSON.stringify(envelope),
        };
    const { data, error } = await db
      .from(dedicated ? table : "support_tickets")
      .insert(payload as never)
      .select("*")
      .single();
    if (error) {
      if (dedicated && isMissingTableError(error)) {
        unavailableTables.add(table);
        return insertDoc<T>(input);
      }
      return { doc: null, error: error.message };
    }
    return { doc: toDoc<T>(data as unknown as RawRow, dedicated, tag), error: null };
  } catch (e) {
    return { doc: null, error: e instanceof Error ? e.message : "Store insert failed" };
  }
}

export async function updateDoc<T extends Record<string, unknown>>(
  collection: CollectionName,
  id: string,
  patch: { status?: string; ref?: string; data?: Partial<T> },
): Promise<{ doc: StoreDoc<T> | null; error: string | null }> {
  const db = getServerSupabase();
  const table = TABLE_MAP[collection];
  const tag = TAG_MAP[collection];
  const dedicated = !unavailableTables.has(table);

  try {
    const currentRes = await db.from(dedicated ? table : "support_tickets").select("*").eq("id", id).maybeSingle();
    if (currentRes.error || !currentRes.data) {
      return { doc: null, error: currentRes.error?.message ?? "Record not found" };
    }
    const current = toDoc<T>(currentRes.data as unknown as RawRow, dedicated, tag);
    if (!current) return { doc: null, error: "Record not found" };

    const nextStatus = patch.status ?? current.status;
    const nextRef = patch.ref ?? current.ref;
    const nextData = (patch.data ? { ...current.data, ...patch.data } : current.data) as T;

    const envelope: Envelope<T> = {
      __env: 1,
      ref: nextRef,
      userId: current.user_id,
      status: nextStatus,
      createdAt: current.created_at,
      data: nextData,
    };

    const payload = dedicated
      ? { status: nextStatus, ref: nextRef, data: nextData }
      : {
          subject: `SYS:${tag}:${nextRef}`,
          status: "open",
          description: JSON.stringify(envelope),
        };

    const { data, error } = await db
      .from(dedicated ? table : "support_tickets")
      .update(payload)
      .eq("id", id)
      .select("*")
      .single();
    if (error) {
      if (dedicated && isMissingTableError(error)) {
        unavailableTables.add(table);
        return updateDoc<T>(collection, id, patch);
      }
      return { doc: null, error: error.message };
    }
    if (nextStatus === "deleted") return { doc: null, error: null };
    return { doc: toDoc<T>(data as unknown as RawRow, dedicated, tag), error: null };
  } catch (e) {
    return { doc: null, error: e instanceof Error ? e.message : "Store update failed" };
  }
}
