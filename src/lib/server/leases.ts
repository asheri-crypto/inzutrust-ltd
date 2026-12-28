import { getServerSupabase, randomNumericCode } from "@/lib/server/config";

export interface InviteTermsData {
  invite_token: string;
  tenant_full_name: string;
  tenant_national_id: string;
  service_charge_rwf: number;
  deposit_rwf: number;
  due_day_of_month: number;
  grace_period_days: number;
  advance_months: number;
  start_date: string;
  end_date: string;
  business_name: string;
  [key: string]: unknown;
}

export async function generateLeaseRef(): Promise<string> {
  const db = getServerSupabase();
  for (let i = 0; i < 20; i += 1) {
    const ref = `LS-${randomNumericCode(6)}`;
    const { data } = await db.from("leases").select("id").eq("lease_ref", ref).limit(1);
    if (!data || data.length === 0) return ref;
  }
  return `LS-${Date.now().toString().slice(-8)}`;
}
