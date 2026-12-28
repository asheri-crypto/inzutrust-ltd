import { NextResponse } from "next/server";
import { handleRouteError } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { RWANDA_FINANCIAL_INSTITUTIONS } from "@/lib/server/checks";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { data } = await getServerSupabase().from("financial_institutions").select("*").limit(100);
    const merged: { id: string | null; institution_name: string; institution_type: string | null }[] = [];
    const seen = new Set<string>();
    for (const row of data ?? []) {
      const name = String(row.institution_name);
      seen.add(name.toLowerCase());
      merged.push({ id: String(row.id), institution_name: name, institution_type: (row.institution_type as string | null) ?? null });
    }
    for (const b of RWANDA_FINANCIAL_INSTITUTIONS) {
      if (!seen.has(b.institution_name.toLowerCase())) {
        merged.push({ id: null, institution_name: b.institution_name, institution_type: b.institution_type });
      }
    }
    return NextResponse.json({ institutions: merged });
  } catch (error) {
    return handleRouteError(error);
  }
}
