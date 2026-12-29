import {
  isPaymentVerified,
  type PaymentRow,
  type SupportTicketRow,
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

export interface DevInsights {
  generatedAt: string;
  tickets: DevTicket[];
  telemetry: DevTelemetry;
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

  // Voice of the User is strictly suggestions & product questions — never Help Desk disputes or SYS envelopes.
  const [ticketsRes, usersRes, paymentsRes, flagState] = await Promise.all([
    db.from("support_tickets")
      .select("*")
      .in("category", ["suggestion", "product_question"])
      .order("created_at", { ascending: false })
      .limit(500),
    db.from("users").select("id, full_name, preferred_lang").limit(5000),
    db.from("payments").select("status, platform_fee_rwf").limit(5000),
    loadFeatureFlags(),
  ]);
  const latencyMs = Date.now() - t0;

  if (ticketsRes.error) errors.push(ticketsRes.error.message);
  if (usersRes.error) errors.push(usersRes.error.message);
  if (paymentsRes.error) errors.push(paymentsRes.error.message);
  if (flagState.error) errors.push(flagState.error);

  const tickets: DevTicket[] = ((ticketsRes.data ?? []) as SupportTicketRow[])
    .filter((tk) => {
      const subject = String(tk.subject ?? "");
      return !subject.startsWith("SYS:") && subject !== "SYS-IGNORE" && !subject.includes("SYS-IGNORE");
    })
    .map((tk) => ({
      ...tk,
      roadmap_stage: normalizeStage(tk.roadmap_stage),
      admin_reply: tk.admin_reply ?? null,
    }));

  const users = ((usersRes.data ?? []) as Pick<UserRow, "id" | "full_name" | "preferred_lang">[])
    .filter((u) => u.full_name !== "SYS-IGNORE");
  const langCounts: Record<"KINY" | "ENG" | "FRE" | "KISW", number> = { KINY: 0, ENG: 0, FRE: 0, KISW: 0 };
  for (const u of users) langCounts[normalizeLang(u.preferred_lang)] += 1;
  const totalUsers = users.length || 1;
  const languages = (["KINY", "ENG", "FRE", "KISW"] as const).map((key) => ({
    key,
    count: langCounts[key],
    percent: users.length ? Math.round((langCounts[key] / totalUsers) * 100) : 0,
  }));

  const payments = (paymentsRes.data ?? []) as Pick<PaymentRow, "status" | "platform_fee_rwf">[];
  const verified = payments.filter((p) => isPaymentVerified(p));
  const feeVolume = verified.reduce((sum, p) => sum + (Number(p.platform_fee_rwf) || 0), 0);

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
        status: ticketsRes.error || usersRes.error || paymentsRes.error ? "error" : "live",
        latency_ms: latencyMs,
        error: ticketsRes.error?.message || usersRes.error?.message || paymentsRes.error?.message || null,
      },
      smsGateway: {
        status: smsProvider === "none" ? "sandbox" : "configured",
        provider: smsProvider,
        otp_mode: smsProvider === "none" ? "sandbox_otp_display" : "sms_delivery",
      },
      paymentSplitRails: {
        status: paymentsRes.error ? "error" : "live",
        verified_payments: verified.length,
        fee_volume_rwf: Math.round(feeVolume),
      },
      ussdHandler: {
        status: ussdStatus,
        shortcode: "*801*909#",
        menu_enabled: ussdEnabledFlag,
        service_code_configured: serviceCodeConfigured,
      },
      languages,
    },
    flags: flagState.flags,
    flagSource: flagState.source,
    errors,
  };
}
