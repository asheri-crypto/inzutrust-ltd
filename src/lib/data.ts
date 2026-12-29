import { describeSupabaseError, getSupabase } from "@/lib/supabase";

/** Exact public schema columns of the live INZUTRUST Supabase project. */
export interface UserRow {
  id: string;
  full_name: string;
  phone: string;
  national_id: string;
  email: string | null;
  tin_number: string | null;
  kyc_status: string | null;
  owner_invite_code: string | null;
  role_default?: string | null;
  can_switch_roles?: boolean | null;
  consent_accepted_at?: string | null;
  preferred_lang?: string | null;
  theme_mode?: string | null;
  text_size?: string | null;
  created_at: string;
}

export interface TrustScoreRow {
  user_id: string;
  total_score: number;
  tier: string;
  passport_code: string;
  updated_at: string;
}

export interface PropertyRow {
  id: string;
  owner_id: string;
  property_category: string;
  building_name: string;
  district: string;
  sector: string;
  created_at: string;
}

export interface UnitRow {
  id: string;
  property_id: string;
  unit_number: string;
  unit_type: string | null;
  monthly_rent_rwf: number;
  service_charge_rwf: number;
  status: string;
  created_at: string;
}

export interface LeaseRow {
  id: string;
  owner_id: string;
  tenant_id: string;
  unit_id: string;
  business_name: string | null;
  lease_ref: string;
  status: string;
  due_day_of_month: number;
  grace_period_days: number;
  advance_months: number | null;
  monthly_rent_rwf: number;
  service_charge_rwf: number;
  deposit_rwf: number;
  start_date: string;
  end_date: string;
  tenant_signed_at: string | null;
  owner_signed_at: string | null;
  created_at: string;
}

export interface PaymentRow {
  id: string;
  tenant_id: string;
  lease_id: string;
  status: string;
  platform_fee_rwf: number;
  payment_method: string;
  paid_at: string | null;
  due_date: string | null;
  receipt_code: string;
  transaction_ref: string | null;
  billing_month: string | null;
  days_late: number | null;
  rent_amount_paid_rwf?: number | null;
  total_paid_rwf?: number | null;
  created_at: string;
}

export interface TenantInvitationRow {
  id: string;
  owner_id: string;
  unit_id: string | null;
  owner_invite_code: string;
  invite_token: string;
  status: string;
  monthly_rent_rwf: number;
  tenant_phone: string;
  tenant_full_name: string;
  tenant_national_id: string;
  created_at: string;
}

export interface PassportCheckRow {
  id: string;
  tenant_id: string;
  requester_owner_id?: string | null;
  verdict_tier?: string | null;
  screening_fee_rwf: number;
  created_at: string;
}

export interface FinancialInstitutionRow {
  id: string;
  institution_name: string;
  institution_type: string | null;
  branch_name: string | null;
  verified?: boolean;
  created_at: string;
}

export type ExecutiveRole = "super_admin" | "developer";

export interface BankIntegrityCheckRow {
  id: string;
  tenant_id: string;
  institution_id: string | null;
  integrity_score: number;
  verification_ref?: string | null;
  integrity_verdict?: string | null;
  loan_amount_requested_rwf?: number | null;
  verified_monthly_rent_rwf?: number | null;
  consecutive_on_time_months?: number | null;
  created_at: string;
}

export interface SupportTicketRow {
  id: string;
  user_id: string | null;
  ticket_code: string;
  status: string;
  subject: string;
  category: string;
  description: string | null;
  admin_reply?: string | null;
  roadmap_stage?: string | null;
  user_sentiment_rating?: number | null;
  created_at: string;
}

export type TableName =
  | "users"
  | "trust_scores"
  | "payments"
  | "properties"
  | "units"
  | "leases"
  | "tenant_invitations"
  | "passport_checks"
  | "financial_institutions"
  | "bank_integrity_checks"
  | "support_tickets";

export interface QueryOptions {
  eq?: Record<string, string | number | boolean | null>;
  in?: Record<string, string[]>;
  order?: [string, { ascending: boolean }];
  limit?: number;
}

export interface LiveResult<T> {
  rows: T[];
  error: string | null;
}

/** A live query that returns an empty array plus an explicit error message on failure. */
export async function fetchRows<T>(table: TableName, options: QueryOptions = {}): Promise<LiveResult<T>> {
  try {
    let query = getSupabase().from(table).select("*");
    if (options.eq) {
      for (const [column, value] of Object.entries(options.eq)) {
        query = query.eq(column, value);
      }
    }
    if (options.in) {
      for (const [column, values] of Object.entries(options.in)) {
        if (values.length) query = query.in(column, values);
      }
    }
    if (options.order) query = query.order(options.order[0], options.order[1]);
    if (options.limit) query = query.limit(options.limit);
    const { data, error } = await query;
    if (error) return { rows: [], error: describeSupabaseError(error) };
    return { rows: (data ?? []) as T[], error: null };
  } catch (error) {
    return { rows: [], error: describeSupabaseError(error) };
  }
}

export async function insertRow<T>(
  table: TableName,
  row: Record<string, unknown>,
): Promise<{ row: T | null; error: string | null }> {
  try {
    const { data, error } = await getSupabase().from(table).insert(row).select("*").single();
    if (error) return { row: null, error: describeSupabaseError(error) };
    return { row: data as T, error: null };
  } catch (error) {
    return { row: null, error: describeSupabaseError(error) };
  }
}

export async function updateRow<T>(
  table: TableName,
  id: string,
  patch: Record<string, unknown>,
  idColumn = "id",
): Promise<{ row: T | null; error: string | null }> {
  try {
    const { data, error } = await getSupabase()
      .from(table)
      .update(patch)
      .eq(idColumn, id)
      .select("*")
      .single();
    if (error) return { row: null, error: describeSupabaseError(error) };
    return { row: data as T, error: null };
  } catch (error) {
    return { row: null, error: describeSupabaseError(error) };
  }
}

export function randomDigits(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => String(b % 10)).join("");
}

export function makeCode(prefix: string, digits = 6): string {
  return `${prefix}-${randomDigits(digits)}`;
}

export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("250") && digits.length === 12) {
    return `+250 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`;
  }
  if (digits.startsWith("0") && digits.length === 10) {
    return `+250 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return value.trim();
}

export function phoneKey(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("250")) return digits;
  if (digits.startsWith("0")) return `250${digits.slice(1)}`;
  return digits;
}

export function normalizeNationalId(value: string): string {
  return value.replace(/\D/g, "");
}

export function formatRwf(amount: number): string {
  return `${Math.round(Number(amount) || 0).toLocaleString("en-GB")} RWF`;
}

export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function userRole(user: Pick<UserRow, "owner_invite_code"> & Partial<Pick<UserRow, "role_default">>): "owner" | "tenant" {
  return user.owner_invite_code || user.role_default === "owner" ? "owner" : "tenant";
}

/** Executive roles live in users.role_default and are distinct from owner/tenant financial roles. */
export function executiveRole(user: Partial<Pick<UserRow, "role_default">>): ExecutiveRole | null {
  if (user.role_default === "super_admin") return "super_admin";
  if (user.role_default === "developer") return "developer";
  return null;
}

/** Live DB constraint: payments.status is one of unpaid | partial | paid_late | paid_on_time. */
export function isPaymentVerified(payment: Pick<PaymentRow, "status"> | null | undefined): boolean {
  if (!payment) return false;
  return payment.status === "paid_on_time" || payment.status === "paid_late" || payment.status === "verified";
}

export function paymentMethodToDb(method: string): "mtn_momo" | "airtel_money" | "bank" {
  if (method === "airtel" || method === "airtel_money") return "airtel_money";
  if (method === "bank" || method === "bank_transfer") return "bank";
  return "mtn_momo";
}

export function paymentMethodLabel(method: string): string {
  const db = paymentMethodToDb(method);
  if (db === "airtel_money") return "Airtel Money";
  if (db === "bank") return "Bank Transfer";
  return "MTN Mobile Money";
}

/** DB stores lowercase bronze | silver | gold; render human labels consistently. */
export function tierLabel(tier: string | null | undefined, isOwner = false): string {
  const key = (tier ?? "").toLowerCase();
  const roleWord = isOwner ? "Owner" : "Tenant";
  if (key.startsWith("gold")) return `Gold · Trusted ${roleWord}`;
  if (key.startsWith("silver")) return `Silver · Reliable ${roleWord}`;
  return key.includes("risk") ? "Bronze · Building Trust" : `Bronze · ${isOwner ? "Verified Owner" : "New Tenant"}`;
}

export const VALID_HELP_CATEGORIES = ["payment_issue", "score_dispute", "bug"] as const;

/** Canonical English dispute reason codes stored in ticket subjects; UI renders localized labels. */
export const SCORE_DISPUTE_REASONS = [
  "Incorrect payment record",
  "Late payment was actually on time",
  "Unrecognized lease on my score",
  "Other score discrepancy",
] as const;

export const SCORE_DISPUTE_REASON_KEYS = [
  "ui.score.reasonIncorrect",
  "ui.score.reasonLateActuallyOnTime",
  "ui.score.reasonUnrecognizedLease",
  "ui.score.reasonOther",
] as const;
export type HelpCategory = (typeof VALID_HELP_CATEGORIES)[number];

export function helpCategoryForReason(reason: string): HelpCategory {
  if (reason.includes("score") || reason.includes("dispute")) return "score_dispute";
  if (reason.toLowerCase().includes("technical") || reason.toLowerCase().includes("bug") || reason.toLowerCase().includes("app")) return "bug";
  return "payment_issue";
}

export function currentBillingMonth(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function dueDateForMonth(dueDay: number, date = new Date()): Date {
  const year = date.getFullYear();
  const month = date.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(Math.max(1, Number(dueDay) || 5), lastDay), 23, 59, 59);
}

export interface CountdownState {
  dueDate: Date;
  graceEnd: Date;
  daysUntilDue: number;
  daysLeftInGrace: number;
  daysOverdue: number;
  phase: "before_due" | "grace" | "overdue";
}

export function getDueCountdown(lease: Pick<LeaseRow, "due_day_of_month" | "grace_period_days">, now = new Date()): CountdownState {
  const dueDate = dueDateForMonth(lease.due_day_of_month, now);
  const graceDays = Math.max(0, Number(lease.grace_period_days) || 0);
  const graceEnd = new Date(dueDate);
  graceEnd.setDate(graceEnd.getDate() + graceDays);

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDue = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
  const startOfGraceEnd = new Date(graceEnd.getFullYear(), graceEnd.getMonth(), graceEnd.getDate());
  const dayMs = 86_400_000;
  const daysUntilDue = Math.round((startOfDue.getTime() - startOfToday.getTime()) / dayMs);
  const daysLeftInGrace = Math.round((startOfGraceEnd.getTime() - startOfToday.getTime()) / dayMs);
  const daysOverdue = Math.round((startOfToday.getTime() - startOfDue.getTime()) / dayMs);

  const phase: CountdownState["phase"] =
    daysUntilDue > 0 ? "before_due" : daysLeftInGrace >= 0 ? "grace" : "overdue";
  return { dueDate, graceEnd, daysUntilDue, daysLeftInGrace, daysOverdue, phase };
}

export const RENT_VERIFICATION_FEE_RWF = 2000;
export const TENANT_SCREENING_FEE_RWF = 1000;
export const BANK_INTEGRITY_FEE_RWF = 3000;
