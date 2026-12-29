import { NextResponse } from "next/server";
import { isPaymentVerified } from "@/lib/data";
import { normalizeScoreValue, tierForScore } from "@/lib/server/trust";
import { getServerSupabase } from "@/lib/server/config";
import { loadFeatureFlags } from "@/lib/server/feature-flags";

export const dynamic = "force-dynamic";

/**
 * Africa's Talking USSD callback handler.
 * Activates only when AT_USSD_SERVICE_CODE is configured and matches the request.
 * Flow: *xxx# → enter 6-digit passport/consent code → view Trust Score or verified rent count.
 */
export async function POST(req: Request) {
  const flagState = await loadFeatureFlags();
  const menuEnabled = flagState.flags.find((f) => f.key === "ussd_gatouche_menu")?.is_enabled ?? true;
  if (!menuEnabled) {
    return new NextResponse("END USSD Gatouche menu is currently disabled.", {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const expectedService = process.env.AT_USSD_SERVICE_CODE ?? "";
  if (!expectedService) {
    return NextResponse.json({ error: "USSD shortcode integration is not configured (set AT_USSD_SERVICE_CODE)." }, { status: 503 });
  }

  const contentType = req.headers.get("content-type") ?? "";
  let params: Record<string, string> = {};
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const form = await req.formData();
    for (const [k, v] of form.entries()) params[k] = String(v);
  } else {
    params = (await req.json().catch(() => ({}))) as Record<string, string>;
  }

  if (params.serviceCode && params.serviceCode !== expectedService) {
    return new NextResponse("END Service code not recognized.", {
      headers: { "Content-Type": "text/plain" },
    });
  }

  const text = params.text ?? "";
  const parts = text ? text.split("*") : [];
  const reply = (body: string) =>
    new NextResponse(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });

  if (parts.length === 0) {
    return reply("CON Welcome to INZUTRUST. Enter your 6-digit Passport or Consent Code:");
  }

  const code = parts[0].trim();
  if (!/^\d{6}$/.test(code)) {
    return reply("END Invalid code. Dial again and enter your 6-digit code.");
  }

  if (parts.length === 1) {
    return reply("CON Select inquiry:\n1. Check Trust Score\n2. Verified Rent Summary");
  }

  const db = getServerSupabase();
  const { data: scoreRows } = await db.from("trust_scores").select("*").eq("passport_code", code).limit(1);
  const scoreRow = scoreRows?.[0];
  if (!scoreRow) return reply("END Code not found. Please confirm your code on INZUTRUST.");

  const userId = scoreRow.user_id as string;
  if (parts[1] === "1") {
    const total = normalizeScoreValue(scoreRow.total_score as number);
    const tier = tierForScore(total).toUpperCase();
    return reply(`END Your INZUTRUST Trust Score is ${total}/100 (${tier}). Verify online on INZUTRUST.`);
  }
  if (parts[1] === "2") {
    const { data: pays } = await db.from("payments").select("status, paid_at").eq("tenant_id", userId);
    const verifiedCount = (pays ?? []).filter((p) => isPaymentVerified(p as { status: string })).length;
    return reply(`END You have ${verifiedCount} verified rent payment(s) recorded on INZUTRUST.`);
  }
  return reply("END Invalid option. Dial again to continue.");
}
