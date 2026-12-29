import { NextResponse } from "next/server";
import { loadFeatureFlags } from "@/lib/server/feature-flags";

export const dynamic = "force-dynamic";

/** Public safe subset of live feature flags (no secrets, no admin state). */
export async function GET() {
  try {
    const state = await loadFeatureFlags();
    const map = Object.fromEntries(state.flags.map((f) => [f.key, f.is_enabled]));
    return NextResponse.json({
      bank_integrity_portal: Boolean(map.bank_integrity_portal),
      ussd_gatouche_menu: Boolean(map.ussd_gatouche_menu),
      source: state.source,
    });
  } catch {
    return NextResponse.json({ bank_integrity_portal: true, ussd_gatouche_menu: true, source: "default" });
  }
}
