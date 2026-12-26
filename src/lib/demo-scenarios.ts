import { DEMO_USERS, type DemoUser } from "@/lib/demo-data";
import {
  createPayment,
  DEMO_INVITE_TOKEN,
  formatRwf,
  getSeedInvite,
  saveDemoAlert,
  saveInvite,
  SERVICE_CHARGE_RWF,
  VERIFICATION_FEE_RWF,
} from "@/lib/store";

export interface ScenarioResult {
  message: string;
  reference?: string;
  href?: string;
  scoreDelta: number;
}

export type ApplyScoreDelta = (userId: string, delta: number) => number;

/** Build a timestamp on the given day of the current month (local Kigali demo clock). */
function currentMonthDay(day: number, hour: number, minute: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day, hour, minute, 0, 0)).toISOString();
}

/**
 * Scenario 1 — On-time MoMo payment (152,000 RWF including the 2,000 RWF verification fee).
 * Logs a verified payment (Supabase-first, local fallback), lifts the tenant Trust Score,
 * and hands back the receipt route so the caller can open the new QR receipt.
 */
export async function runOnTimeMomoScenario(
  tenant: DemoUser,
  applyScoreDelta: ApplyScoreDelta,
): Promise<ScenarioResult> {
  const { payment } = await createPayment({
    user_id: tenant.id,
    tenant_name: tenant.full_name,
    owner_name: DEMO_USERS[3].full_name,
    base_rent_rwf: 150000,
    service_charge_rwf: 0,
    amount_rwf: 152000,
    payment_type: "full",
    method: "momo",
    phone: tenant.phone,
    created_at: currentMonthDay(3, 9, 18),
  });

  const nextScore = applyScoreDelta(tenant.id, 12);
  return {
    message: `${formatRwf(payment.amount_rwf)} MoMo verified · ${tenant.full_name} score ${nextScore} (+12)`,
    reference: payment.code,
    href: `/tenant/receipts?code=${encodeURIComponent(payment.code)}`,
    scoreDelta: 12,
  };
}

/**
 * Scenario 2 — 10-day late rent entry.
 * Posts a payment 10 days after the 5th due date, lowers the Trust Score and writes
 * a live overdue alert consumed by /notifications and the AppShell bell dropdown.
 */
export async function runLatePaymentScenario(
  tenant: DemoUser,
  applyScoreDelta: ApplyScoreDelta,
): Promise<ScenarioResult> {
  const baseRent = tenant.monthly_amount_rwf > 0 ? tenant.monthly_amount_rwf : 450000;
  const amount = baseRent + SERVICE_CHARGE_RWF + VERIFICATION_FEE_RWF;
  const { payment } = await createPayment({
    user_id: tenant.id,
    tenant_name: tenant.full_name,
    owner_name: DEMO_USERS[3].full_name,
    base_rent_rwf: baseRent,
    service_charge_rwf: SERVICE_CHARGE_RWF,
    amount_rwf: amount,
    payment_type: "full",
    method: "ussd",
    phone: tenant.phone,
    created_at: currentMonthDay(15, 9, 12),
  });

  const nextScore = applyScoreDelta(tenant.id, -38);
  const alert = saveDemoAlert({
    kind: "overdue",
    title: "10-Day Overdue Rent Alert",
    detail: `${tenant.full_name} · ${formatRwf(amount)} posted 10 days after due date · Trust Score ${nextScore} (−38)`,
    user_id: tenant.id,
    tenant_name: tenant.full_name,
    amount_rwf: amount,
    days_late: 10,
    score_delta: -38,
    reference: payment.code,
  });

  return {
    message: `Overdue alert ${alert.id} · score ${nextScore} (−38)`,
    reference: alert.id,
    href: "/notifications",
    scoreDelta: -38,
  };
}

/**
 * Scenario 3 — Reset and open the seeded owner invite link for pre-filled
 * tenant onboarding, phone OTP and the USSD Gatouche keypad flow.
 */
export function runInviteScenario(): ScenarioResult {
  saveInvite(getSeedInvite());
  return {
    message: `${DEMO_INVITE_TOKEN} reset · pre-filled onboarding & USSD *801*909# ready`,
    reference: DEMO_INVITE_TOKEN,
    href: `/invite/${DEMO_INVITE_TOKEN}`,
    scoreDelta: 0,
  };
}
