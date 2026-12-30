import {
  isPaymentVerified,
  type BankIntegrityCheckRow,
  type FinancialInstitutionRow,
  type LeaseRow,
  type PassportCheckRow,
  type PaymentRow,
  type PropertyRow,
  type SupportTicketRow,
  type TenantInvitationRow,
  type TrustScoreRow,
  type UnitRow,
  type UserRow,
} from "@/lib/data";
import { getServerSupabase } from "@/lib/server/config";
import { loadFeatureFlags, type FeatureFlagState } from "@/lib/server/feature-flags";
import { smsProviderConfigured } from "@/lib/server/sms";

export const ROADMAP_STAGES = ["new_idea", "under_review", "building_next", "shipped"] as const;
export type RoadmapStage = (typeof ROADMAP_STAGES)[number];

export interface DevTicket extends SupportTicketRow {
  roadmap_stage: RoadmapStage;
  admin_reply: string | null;
}

export interface DevTelemetry {
  supabase: { status: "live" | "error"; latency_ms: number; error: string | null };
  smsGateway: { status: "configured" | "sandbox"; provider: string; otp_mode: string };
  paymentSplitRails: { status: "live" | "error"; verified_payments: number; fee_volume_rwf: number };
  ussdHandler: { status: "active" | "sandbox" | "disabled"; shortcode: string; menu_enabled: boolean; service_code_configured: boolean };
  languages: { key: "KINY" | "ENG" | "FRE" | "KISW"; count: number; percent: number }[];
}

export interface DevActivityEvent {
  at: string;
  kind: string;
  title: string;
  detail: string;
}

export interface DevMoneyFlow {
  verified_rent_volume_rwf: number;
  platform_earned_rwf: number;
  payment_fees_rwf: number;
  tenant_check_fees_rwf: number;
  bank_check_fees_rwf: number;
  pending_confirmation_rwf: number;
  pending_count: number;
  total_payments: number;
  verified_payments: number;
  daily: { date: string; earned_rwf: number; transactions: number }[];
}

export interface DevSystemLife {
  users_total: number;
  users_by_role: { role: string; count: number }[];
  table_counts: { table: string; rows: number }[];
  activity: DevActivityEvent[];
  leases_total: number;
  active_leases: number;
  properties_total: number;
  units_total: number;
  trust_avg: number;
  ticket_total: number;
}

export interface DevInsights {
  generatedAt: string;
  tickets: DevTicket[];
  telemetry: DevTelemetry;
  flow: DevMoneyFlow;
  system: DevSystemLife;
  flags: FeatureFlagState[];
  flagSource: FeatureFlagState["source"];
  errors: string[];
}

function normalizeLang(value: string | null | undefined): "KINY" | "ENG" | "FRE" | "KISW" {
  const v = String(value ?? "").toLowerCase();
  if (["kiny", "rw", "kin"].includes(v)) return "KINY";
  if (["fre", "fr"].includes(v)) return "FRE";
  if (["kisw", "sw"].includes(v)) return "KISW";
  return "ENG";
}

function normalizeStage(value: string | null | undefined): RoadmapStage {
  const v = String(value ?? "").toLowerCase();
  return (ROADMAP_STAGES as readonly string[]).includes(v) ? (v as RoadmapStage) : "new_idea";
}

export async function loadDevInsights(): Promise<DevInsights> {
  const db = getServerSupabase();
  const errors: string[] = [];
  const t0 = Date.now();

  const [ticketsRes, usersRes, paymentsRes, leasesRes, propertiesRes, unitsRes, scoresRes, screeningsRes, bankRes, invitesRes, institutionsRes, flagState] = await Promise.all([
    // Voice of the User is strictly suggestions & product questions — never Help Desk disputes or SYS envelopes.
    db.from("support_tickets").select("*").order("created_at", { ascending: false }).limit(5000),
    db.from("users").select("*").limit(5000),
    db.from("payments").select("*").limit(5000),
    db.from("leases").select("*").limit(5000),
    db.from("properties").select("*").limit(5000),
    db.from("units").select("*").limit(5000),
    db.from("trust_scores").select("*").limit(5000),
    db.from("passport_checks").select("*").limit(5000),
    db.from("bank_integrity_checks").select("*").limit(5000),
    db.from("tenant_invitations").select("*").limit(5000),
    db.from("financial_institutions").select("*").limit(5000),
    loadFeatureFlags(),
  ]);
  const latencyMs = Date.now() - t0;

  const queryResults = [ticketsRes, usersRes, paymentsRes, leasesRes, propertiesRes, unitsRes, scoresRes, screeningsRes, bankRes, invitesRes, institutionsRes];
  for (const res of queryResults) {
    if (res.error) errors.push(res.error.message);
  }
  if (flagState.error) errors.push(flagState.error);

  const allTickets = ((ticketsRes.data ?? []) as SupportTicketRow[])
    .filter((tk) => !String(tk.subject ?? "").startsWith("SYS:") && tk.subject !== "SYS-IGNORE" && !String(tk.subject ?? "").includes("SYS-IGNORE"));
  const tickets: DevTicket[] = allTickets
    .filter((tk) => ["suggestion", "product_question"].includes(String(tk.category ?? "")))
    .map((tk) => ({
      ...tk,
      roadmap_stage: normalizeStage(tk.roadmap_stage),
      admin_reply: tk.admin_reply ?? null,
    }));

  const users = ((usersRes.data ?? []) as UserRow[])
    .filter((u) => u.full_name !== "SYS-IGNORE" && !String(u.email ?? "").startsWith("SYS-IGNORE"));
  const langCounts: Record<"KINY" | "ENG" | "FRE" | "KISW", number> = { KINY: 0, ENG: 0, FRE: 0, KISW: 0 };
  for (const u of users) langCounts[normalizeLang(u.preferred_lang)] += 1;
  const totalUsers = users.length || 1;
  const languages = (["KINY", "ENG", "FRE", "KISW"] as const).map((key) => ({
    key,
    count: langCounts[key],
    percent: users.length ? Math.round((langCounts[key] / totalUsers) * 100) : 0,
  }));
  const roleCounts = new Map<string, number>();
  for (const u of users) {
    const role = String(u.role_default ?? "tenant");
    roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
  }
  const usersByRole = [...roleCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([role, count]) => ({ role, count }));

  const payments = (paymentsRes.data ?? []) as PaymentRow[];
  const leases = (leasesRes.data ?? []) as LeaseRow[];
  const properties = (propertiesRes.data ?? []) as PropertyRow[];
  const units = (unitsRes.data ?? []) as UnitRow[];
  const scores = (scoresRes.data ?? []) as TrustScoreRow[];
  const screenings = (screeningsRes.data ?? []) as PassportCheckRow[];
  const bankChecks = (bankRes.data ?? []) as (BankIntegrityCheckRow & { check_fee_rwf?: number })[];
  const invites = (invitesRes.data ?? []) as TenantInvitationRow[];
  const institutions = (institutionsRes.data ?? []) as FinancialInstitutionRow[];

  const verified = payments.filter((p) => isPaymentVerified(p));
  const pending = payments.filter((p) => !isPaymentVerified(p));
  const paymentFees = verified.reduce((sum, p) => sum + (Number(p.platform_fee_rwf) || 0), 0);
  const tenantCheckFees = screenings.reduce((sum, c) => sum + (Number(c.screening_fee_rwf) || 0), 0);
  const bankCheckFees = bankChecks.reduce((sum, c) => sum + (Number(c.check_fee_rwf) || 0), 0);
  const verifiedRentVolume = verified.reduce((sum, p) => {
    const raw = p.rent_amount_paid_rwf ?? ((Number(p.total_paid_rwf) || 0) - (Number(p.platform_fee_rwf) || 0));
    return sum + (Number(raw) || 0);
  }, 0);
  const pendingHeld = pending.reduce((sum, p) => sum + (Number(p.total_paid_rwf) || 0), 0);

  // 14-day live money & transaction trail.
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  const dayKeys = Array.from({ length: 14 }, (_, i) => new Date(todayUtc.getTime() - (13 - i) * 86_400_000).toISOString().slice(0, 10));
  const dailyMap = new Map(dayKeys.map((date) => [date, { date, earned_rwf: 0, transactions: 0 }]));
  const bump = (iso: string | null | undefined, earned: number, tx = 1) => {
    const b = dailyMap.get(String(iso ?? "").slice(0, 10));
    if (b) { b.earned_rwf += earned; b.transactions += tx; }
  };
  for (const p of payments) bump(p.created_at, isPaymentVerified(p) ? (Number(p.platform_fee_rwf) || 0) : 0);
  for (const c of screenings) bump(c.created_at, Number(c.screening_fee_rwf) || 0);
  for (const c of bankChecks) bump(c.created_at, Number(c.check_fee_rwf) || 0);

  // Everyday-life activity feed: real Supabase rows ordered by timestamp.
  const events: DevActivityEvent[] = [];
  for (const u of users) {
    events.push({ at: u.created_at, kind: "USER", title: `Registered ${u.full_name}`, detail: `${u.phone} · ${String(u.role_default ?? "tenant")}` });
  }
  for (const p of payments) {
    events.push({
      at: p.created_at,
      kind: "PAYMENT",
      title: `Payment ${String(p.status ?? "").replace(/_/g, " ")}`,
      detail: `${p.receipt_code} · ${formatNumber(p.total_paid_rwf)} RWF · fee ${formatNumber(p.platform_fee_rwf)} RWF`,
    });
  }
  for (const l of leases) {
    events.push({ at: l.created_at, kind: "LEASE", title: `Lease created (${String(l.status ?? "")})`, detail: `ID ${l.id.slice(0, 8)}` });
  }
  for (const c of screenings) {
    events.push({ at: c.created_at, kind: "SCREENING", title: "Tenant screening check", detail: `fee ${formatNumber(c.screening_fee_rwf)} RWF` });
  }
  for (const c of bankChecks) {
    events.push({ at: c.created_at, kind: "BANK CHECK", title: "Bank integrity check", detail: `score ${c.integrity_score ?? "-"}` });
  }
  for (const tk of allTickets) {
    events.push({ at: tk.created_at, kind: "TICKET", title: tk.subject, detail: `${tk.ticket_code} · ${tk.category}` });
  }
  for (const pr of properties) {
    events.push({ at: pr.created_at, kind: "PROPERTY", title: "Property registered", detail: pr.building_name || pr.id.slice(0, 8) });
  }
  events.sort((a, b) => String(b.at).localeCompare(String(a.at)));

  const smsProvider = smsProviderConfigured();
  const ussdEnabledFlag = flagState.flags.find((f) => f.key === "ussd_gatouche_menu")?.is_enabled ?? true;
  const serviceCodeConfigured = Boolean(process.env.AT_USSD_SERVICE_CODE);
  const ussdStatus: DevTelemetry["ussdHandler"]["status"] = !ussdEnabledFlag
    ? "disabled"
    : serviceCodeConfigured
      ? "active"
      : "sandbox";

  return {
    generatedAt: new Date().toISOString(),
    tickets,
    telemetry: {
      supabase: {
        status: queryResults.some((r) => r.error) ? "error" : "live",
        latency_ms: latencyMs,
        error: queryResults.find((r) => r.error)?.error?.message ?? null,
      },
      smsGateway: {
        status: smsProvider === "none" ? "sandbox" : "configured",
        provider: smsProvider,
        otp_mode: smsProvider === "none" ? "sandbox_otp_display" : "sms_delivery",
      },
      paymentSplitRails: {
        status: paymentsRes.error ? "error" : "live",
        verified_payments: verified.length,
        fee_volume_rwf: Math.round(paymentFees),
      },
      ussdHandler: {
        status: ussdStatus,
        shortcode: "*801*909#",
        menu_enabled: ussdEnabledFlag,
        service_code_configured: serviceCodeConfigured,
      },
      languages,
    },
    flow: {
      verified_rent_volume_rwf: Math.round(verifiedRentVolume),
      platform_earned_rwf: Math.round(paymentFees + tenantCheckFees + bankCheckFees),
      payment_fees_rwf: Math.round(paymentFees),
      tenant_check_fees_rwf: Math.round(tenantCheckFees),
      bank_check_fees_rwf: Math.round(bankCheckFees),
      pending_confirmation_rwf: Math.round(pendingHeld),
      pending_count: pending.length,
      total_payments: payments.length,
      verified_payments: verified.length,
      daily: dayKeys.map((d) => dailyMap.get(d) as { date: string; earned_rwf: number; transactions: number }),
    },
    system: {
      users_total: users.length,
      users_by_role: usersByRole,
      table_counts: [
        { table: "users", rows: users.length },
        { table: "payments", rows: payments.length },
        { table: "leases", rows: leases.length },
        { table: "properties", rows: properties.length },
        { table: "units", rows: units.length },
        { table: "trust_scores", rows: scores.length },
        { table: "support_tickets", rows: allTickets.length },
        { table: "passport_checks", rows: screenings.length },
        { table: "bank_integrity_checks", rows: bankChecks.length },
        { table: "tenant_invitations", rows: invites.length },
        { table: "financial_institutions", rows: institutions.length },
      ],
      activity: events.slice(0, 16),
      leases_total: leases.length,
      active_leases: leases.filter((l) => String(l.status ?? "").toLowerCase().includes("active")).length,
      properties_total: properties.length,
      units_total: units.length,
      trust_avg: scores.length ? Math.round((scores.reduce((s, r) => s + Number(r.total_score || 0), 0) / scores.length) * 10) / 10 : 0,
      ticket_total: allTickets.length,
    },
    flags: flagState.flags,
    flagSource: flagState.source,
    errors,
  };
}

function formatNumber(n: number | null | undefined): string {
  return Math.round(Number(n) || 0).toLocaleString("en-US");
}
