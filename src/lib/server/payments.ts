import { isPaymentVerified, paymentMethodToDb, type LeaseRow, type PaymentRow, type UserRow } from "@/lib/data";
import { RENT_VERIFICATION_FEE_RWF } from "@/lib/data";
import { getServerSupabase, isMomoConfigured, momoConfig, randomNumericCode, randomUuid } from "@/lib/server/config";
import { HttpError } from "@/lib/server/auth";
import { findDoc, insertDoc, listDocs, updateDoc } from "@/lib/server/store";
import { notifyUser } from "@/lib/server/notify";
import { recomputeTrustScore } from "@/lib/server/trust";

export function formatRwfLocal(amount: number): string {
  return `${Math.round(Number(amount) || 0).toLocaleString("en-GB")} RWF`;
}

/** Calendar days past due date (0 when paid on/before due date). Grace applied in trust score. */
export function computeDaysLate(dueDateStr: string, paidAt: Date): number {
  return daysPastDue(dueDateStr, paidAt);
}

/** Simple, exact calendar-day difference past the due date (0 on/before due date). */
export function daysPastDue(dueDateStr: string, paidAt: Date): number {
  const [y, m, d] = dueDateStr.slice(0, 10).split("-").map(Number);
  const dueUtc = Date.UTC(y, (m || 1) - 1, d || 1);
  const paidDayUtc = Date.UTC(paidAt.getUTCFullYear(), paidAt.getUTCMonth(), paidAt.getUTCDate());
  return Math.max(0, Math.round((paidDayUtc - dueUtc) / 86_400_000));
}

export function billingPeriodForLease(lease: LeaseRow, now = new Date()): { month: string; dueDate: string } {
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  return billingPeriodForMonth(lease, month);
}

export function billingPeriodForMonth(lease: LeaseRow, month: string): { month: string; dueDate: string } {
  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  if (!/^\d{4}-\d{2}$/.test(month) || Number.isNaN(year) || monthIndex < 0 || monthIndex > 11) {
    throw new HttpError(400, "Billing month must be in YYYY-MM format.");
  }
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const dueDay = Math.min(Math.max(1, Number(lease.due_day_of_month) || 5), lastDay);
  return { month, dueDate: `${month}-${String(dueDay).padStart(2, "0")}` };
}

export function allowedBillingMonths(now = new Date()): string[] {
  const out: string[] = [];
  for (let offset = -1; offset <= 2; offset += 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// MTN MoMo Collection API (real HTTP integration when MOMO_* credentials exist)
// ---------------------------------------------------------------------------

async function momoToken(): Promise<string> {
  const cfg = momoConfig();
  const res = await fetch(`${cfg.baseUrl}/collection/token/`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": cfg.subscriptionKey,
      Authorization: `Basic ${Buffer.from(`${cfg.apiUser}:${cfg.apiKey}`).toString("base64")}`,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new HttpError(502, `MTN MoMo authentication failed (HTTP ${res.status}): ${text.slice(0, 180)}`);
  }
  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) throw new HttpError(502, "MTN MoMo did not return an access token.");
  return body.access_token;
}

export async function momoRequestToPay(params: {
  payerMsisdn: string;
  amountRwf: number;
  externalId: string;
  payeeNote: string;
}): Promise<{ referenceId: string }> {
  const cfg = momoConfig();
  const token = await momoToken();
  const referenceId = randomUuid();
  const msisdn = params.payerMsisdn.replace(/\D/g, "").replace(/^0/, "250");
  const res = await fetch(`${cfg.baseUrl}/collection/v1_0/requesttopay`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Reference-Id": referenceId,
      "X-Target-Environment": cfg.targetEnv,
      "Ocp-Apim-Subscription-Key": cfg.subscriptionKey,
      "Content-Type": "application/json",
      ...(cfg.callbackUrl ? { "X-Callback-Url": cfg.callbackUrl } : {}),
    },
    body: JSON.stringify({
      amount: String(Math.round(params.amountRwf)),
      currency: cfg.currency,
      externalId: params.externalId.slice(0, 45),
      payer: { partyIdType: cfg.partyIdType, partyId: msisdn },
      payerMessage: params.payeeNote.slice(0, 160),
      payeeNote: params.payeeNote.slice(0, 160),
    }),
  });
  if (res.status !== 202) {
    const text = await res.text();
    throw new HttpError(502, `MTN MoMo requesttopay rejected (HTTP ${res.status}): ${text.slice(0, 180)}`);
  }
  return { referenceId };
}

export async function momoGetRequestStatus(referenceId: string): Promise<"PENDING" | "SUCCESSFUL" | "FAILED"> {
  const cfg = momoConfig();
  const token = await momoToken();
  const res = await fetch(`${cfg.baseUrl}/collection/v1_0/requesttopay/${referenceId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Target-Environment": cfg.targetEnv,
      "Ocp-Apim-Subscription-Key": cfg.subscriptionKey,
    },
  });
  if (!res.ok) return "PENDING";
  const body = (await res.json()) as { status?: string };
  const status = (body.status ?? "PENDING").toUpperCase();
  if (status === "SUCCESSFUL") return "SUCCESSFUL";
  if (status === "FAILED") return "FAILED";
  return "PENDING";
}

// ---------------------------------------------------------------------------
// Payment lifecycle metadata (stored via dual store, keyed by payment.id)
// ---------------------------------------------------------------------------

export type PaymentLifecycleState = "pending" | "verified" | "rejected" | "failed";

export interface PaymentMetaData {
  payment_id: string;
  lease_id: string;
  tenant_id: string;
  owner_id: string;
  billing_month: string;
  method: string;
  phone: string;
  mode: "momo_api" | "manual_confirmation";
  instructions: string;
  momo_ref: string | null;
  rent_rwf: number;
  fee_rwf: number;
  total_rwf: number;
  state_note?: string | null;
  requested_at?: string;
  confirmed_at?: string | null;
  confirmed_by?: string | null;
  confirmed_method?: "owner" | "momo_api" | null;
  transaction_ref?: string | null;
}

export type EnrichedPayment = PaymentRow & {
  lifecycle_status: PaymentLifecycleState;
  meta: PaymentMetaData | null;
};

export async function getPaymentMetaMap(paymentIds: string[]): Promise<Map<string, { id: string; status: string; data: PaymentMetaData }>> {
  const map = new Map<string, { id: string; status: string; data: PaymentMetaData }>();
  if (!paymentIds.length) return map;
  const idSet = new Set(paymentIds);
  const { docs } = await listDocs<PaymentMetaData>("payment", {
    limit: 5000,
    where: (d) => idSet.has(String(d.data.payment_id ?? "")),
  });
  for (const d of docs) {
    const pid = String(d.data.payment_id ?? "");
    const existing = map.get(pid);
    if (!existing || new Date(d.created_at).getTime() >= new Date(map.get(pid)!.data.requested_at ?? "1970-01-01").getTime()) {
      if (!existing || d.status === "verified" || existing.status !== "verified") {
        map.set(pid, { id: d.id, status: d.status, data: d.data });
      }
    }
  }
  return map;
}

function lifecycleFrom(payment: PaymentRow, metaEntry: { status: string } | undefined): PaymentLifecycleState {
  if (isPaymentVerified(payment) || metaEntry?.status === "verified") return "verified";
  if (metaEntry?.status === "rejected" || metaEntry?.status === "failed") return metaEntry.status;
  return "pending";
}

function enrichPayment(payment: PaymentRow, metaMap: Map<string, { id: string; status: string; data: PaymentMetaData }>): EnrichedPayment {
  const entry = metaMap.get(payment.id);
  return {
    ...payment,
    lifecycle_status: lifecycleFrom(payment, entry ? { status: entry.status } : undefined),
    meta: entry?.data ?? null,
  };
}

async function savePaymentMeta(paymentId: string, userId: string, status: PaymentLifecycleState, data: PaymentMetaData) {
  const existing = await findDoc<PaymentMetaData>("payment", paymentId);
  if (existing) {
    await updateDoc<PaymentMetaData & Record<string, unknown>>("payment", existing.id, {
      status,
      data: data as PaymentMetaData & Record<string, unknown>,
    });
  } else {
    await insertDoc<PaymentMetaData & Record<string, unknown>>({
      collection: "payment",
      userId,
      ref: paymentId,
      status,
      data: data as PaymentMetaData & Record<string, unknown>,
    });
  }
}

async function nextReceiptCode(): Promise<string> {
  const db = getServerSupabase();
  for (let i = 0; i < 12; i += 1) {
    const candidate = `INZ-${randomNumericCode(6)}`;
    const { data } = await db.from("payments").select("id").eq("receipt_code", candidate).limit(1);
    if (!data || data.length === 0) return candidate;
  }
  return `INZ-${Date.now().toString().slice(-8)}`;
}

export async function listPaymentsForUser(user: UserRow, role: "owner" | "tenant"): Promise<EnrichedPayment[]> {
  const db = getServerSupabase();
  const leaseQuery = role === "owner"
    ? db.from("leases").select("id").eq("owner_id", user.id)
    : db.from("leases").select("id").eq("tenant_id", user.id);
  const { data: leaseRows } = await leaseQuery;
  const leaseIds = (leaseRows ?? []).map((r) => String(r.id));

  const [ownPay, leasePay] = await Promise.all([
    role === "tenant" ? db.from("payments").select("*").eq("tenant_id", user.id) : Promise.resolve({ data: [] }),
    leaseIds.length ? db.from("payments").select("*").in("lease_id", leaseIds) : Promise.resolve({ data: [] }),
  ]);
  const merged = new Map<string, PaymentRow>();
  for (const r of [...(ownPay.data ?? []), ...(leasePay.data ?? [])]) {
    merged.set(String(r.id), r as PaymentRow);
  }
  let rows = Array.from(merged.values()).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  // Reconcile pending MoMo API requests against MTN before returning.
  const pendingIds = rows.filter((p) => !isPaymentVerified(p)).map((p) => p.id);
  const metaMap = await getPaymentMetaMap(pendingIds);
  if (isMomoConfigured()) {
    let reconciledCount = 0;
    for (const p of rows) {
      if (isPaymentVerified(p)) continue;
      const entry = metaMap.get(p.id);
      if (entry?.status === "pending" && entry.data.mode === "momo_api" && reconciledCount < 6) {
        reconciledCount += 1;
        const fresh = await reconcileMomoPayment(p, entry);
        rows = rows.map((r) => (r.id === p.id ? fresh : r));
      }
    }
  }

  const finalMeta = await getPaymentMetaMap(rows.map((r) => r.id));
  return rows.map((r) => enrichPayment(r, finalMeta)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

export async function initiatePayment(input: {
  tenant: UserRow;
  lease: LeaseRow;
  method: "momo" | "airtel" | "bank";
  phone: string;
  billingMonth?: string;
}): Promise<{
  payment: PaymentRow;
  lifecycle_status: PaymentLifecycleState;
  meta: PaymentMetaData;
  mode: "momo_api" | "manual_confirmation";
  instructions: string;
}> {
  const db = getServerSupabase();
  const now = new Date();
  const month = input.billingMonth?.trim() || billingPeriodForLease(input.lease, now).month;
  if (!allowedBillingMonths(now).includes(month)) {
    throw new HttpError(400, "Select the previous, current, or an upcoming billing month (within 2 months ahead).");
  }
  const { dueDate } = billingPeriodForMonth(input.lease, month);
  const rentRw = input.lease.monthly_rent_rwf + (input.lease.service_charge_rwf || 0);
  const feeRw = RENT_VERIFICATION_FEE_RWF;
  const total = rentRw + feeRw;

  const { data: monthRows } = await db
    .from("payments")
    .select("*")
    .eq("lease_id", input.lease.id)
    .eq("tenant_id", input.tenant.id)
    .eq("billing_month", month);
  const existingRows = (monthRows ?? []) as PaymentRow[];
  const alreadyVerified = existingRows.find((p) => isPaymentVerified(p));
  if (alreadyVerified) {
    throw new HttpError(
      409,
      `Rent for ${month} is already verified on receipt ${alreadyVerified.receipt_code}. No duplicate payment can be submitted.`,
    );
  }

  // Reuse an active pending submission for the same month instead of creating duplicates.
  if (existingRows.length) {
    const metaMap = await getPaymentMetaMap(existingRows.map((p) => p.id));
    const activePending = existingRows.find((p) => {
      const st = lifecycleFrom(p, metaMap.get(p.id) ? { status: metaMap.get(p.id)!.status } : undefined);
      return st === "pending";
    });
    if (activePending) {
      let current = activePending;
      let entry = metaMap.get(activePending.id);
      if (entry?.data.mode === "momo_api" && isMomoConfigured()) {
        current = await reconcileMomoPayment(activePending, entry);
        if (isPaymentVerified(current)) {
          throw new HttpError(409, `MTN MoMo already confirmed payment ${current.receipt_code} for ${month}.`);
        }
      }
      entry = entry ?? (await getPaymentMetaMap([current.id])).get(current.id);
      const meta: PaymentMetaData = entry?.data ?? {
        payment_id: current.id,
        lease_id: input.lease.id,
        tenant_id: input.tenant.id,
        owner_id: input.lease.owner_id,
        billing_month: month,
        method: input.method,
        phone: input.phone,
        mode: "manual_confirmation",
        instructions: "Your payment request for this month is pending landlord confirmation.",
        momo_ref: current.transaction_ref,
        rent_rwf: rentRw,
        fee_rwf: feeRw,
        total_rwf: total,
      };
      return {
        payment: current,
        lifecycle_status: "pending",
        meta,
        mode: meta.mode,
        instructions: meta.instructions,
      };
    }
  }

  const ownerRes = await db.from("users").select("full_name, phone").eq("id", input.lease.owner_id).maybeSingle();
  const ownerName = ownerRes.data?.full_name ?? "Property Owner";
  const ownerPhone = ownerRes.data?.phone ?? "landlord phone on lease";
  const receiptCode = await nextReceiptCode();

  let mode: "momo_api" | "manual_confirmation" = "manual_confirmation";
  let momoRef: string | null = null;
  let instructions = `Pay ${formatRwfLocal(total)} (rent + service charge ${formatRwfLocal(rentRw)} + verification fee ${formatRwfLocal(feeRw)}) to your landlord ${ownerName} at ${ownerPhone} using ${paymentMethodToDb(input.method).replace("_", " ").toUpperCase()}. Quote reference ${receiptCode} in the transfer message, then tap "I have sent payment" / notify your landlord to confirm receipt on INZUTRUST.`;

  if (input.method === "momo" && isMomoConfigured()) {
    const { referenceId } = await momoRequestToPay({
      payerMsisdn: input.phone,
      amountRwf: total,
      externalId: receiptCode,
      payeeNote: `INZUTRUST ${input.lease.lease_ref} ${receiptCode}`,
    });
    momoRef = referenceId;
    mode = "momo_api";
    instructions = "Approve the MTN MoMo PIN prompt on your phone. INZUTRUST will automatically confirm payment status with MTN MoMo.";
  }

  const { data: inserted, error } = await db
    .from("payments")
    .insert({
      tenant_id: input.tenant.id,
      lease_id: input.lease.id,
      status: "unpaid",
      platform_fee_rwf: feeRw,
      payment_method: paymentMethodToDb(input.method),
      paid_at: null,
      due_date: dueDate,
      receipt_code: receiptCode,
      transaction_ref: momoRef ?? `AWAITING-${receiptCode}`,
      billing_month: month,
      days_late: 0,
      rent_amount_paid_rwf: rentRw,
      total_paid_rwf: total,
    })
    .select("*")
    .single();
  if (error || !inserted) throw new HttpError(500, error?.message ?? "Failed to save payment request.");

  const payment = inserted as PaymentRow;
  const meta: PaymentMetaData = {
    payment_id: payment.id,
    lease_id: input.lease.id,
    tenant_id: input.tenant.id,
    owner_id: input.lease.owner_id,
    billing_month: month,
    method: input.method,
    phone: input.phone,
    mode,
    instructions,
    momo_ref: momoRef,
    rent_rwf: rentRw,
    fee_rwf: feeRw,
    total_rwf: total,
    state_note: null,
    requested_at: now.toISOString(),
    confirmed_at: null,
  };
  await savePaymentMeta(payment.id, input.tenant.id, "pending", meta);

  if (mode === "manual_confirmation") {
    await notifyUser({
      userId: input.lease.owner_id,
      title: "Rent payment awaiting confirmation",
      body: `${input.tenant.full_name} submitted ${formatRwfLocal(total)} via ${input.method === "bank" ? "Bank Transfer" : input.method === "airtel" ? "Airtel Money" : "MTN MoMo"} (ref ${payment.receipt_code}) for ${month}. Confirm receipt in Owner Control Center.`,
      title_key: "ui.notif.rentPendingOwner.title",
      body_key: "ui.notif.rentPendingOwner.body",
      vars: {
        name: input.tenant.full_name,
        total: formatRwfLocal(total),
        method: input.method === "bank" ? "Bank Transfer" : input.method === "airtel" ? "Airtel Money" : "MTN MoMo",
        code: payment.receipt_code,
        month,
      },
      type: "payment_pending",
      href: "/owner",
      sendSms: true,
      dedupeKey: `pay-pending-owner-${payment.id}`,
    });
  }
  await notifyUser({
    userId: input.tenant.id,
    title: mode === "momo_api" ? "Approve MTN MoMo prompt" : "Payment submitted — pending confirmation",
    body:
      mode === "momo_api"
        ? `MTN MoMo prompt sent for ${formatRwfLocal(total)} (ref ${payment.receipt_code}). Enter your MoMo PIN on your phone to complete.`
        : `Your ${formatRwfLocal(total)} payment (${payment.receipt_code}) is recorded as pending. Your landlord will confirm receipt and issue your verified receipt.`,
    title_key: mode === "momo_api" ? "ui.notif.momoPrompt.title" : "ui.notif.pendingTenant.title",
    body_key: mode === "momo_api" ? "ui.owner.mobileMoneyPrompt" : "ui.owner.paymentPendingTenant",
    vars: mode === "momo_api"
      ? { amount: formatRwfLocal(total), code: payment.receipt_code }
      : { amount: formatRwfLocal(total), code: payment.receipt_code },
    type: "payment_pending",
    href: "/tenant/pay",
    dedupeKey: `pay-pending-tenant-${payment.id}`,
  });

  return { payment, lifecycle_status: "pending", meta, mode, instructions };
}

export async function settlePaymentVerified(
  paymentId: string,
  transactionRef?: string | null,
  actor: { userId: string; method: "owner" | "momo_api" } = { userId: "system", method: "owner" },
): Promise<PaymentRow> {
  const db = getServerSupabase();
  const { data: existing, error } = await db.from("payments").select("*").eq("id", paymentId).maybeSingle();
  if (error || !existing) throw new HttpError(404, "Payment record not found.");
  const payment = existing as PaymentRow;
  if (isPaymentVerified(payment)) return payment;

  const { data: lease } = await db.from("leases").select("*").eq("id", payment.lease_id).maybeSingle();
  const now = new Date();
  const dueDate = payment.due_date ?? (lease ? billingPeriodForLease(lease as LeaseRow, now).dueDate : now.toISOString().slice(0, 10));
  const daysLate = daysPastDue(dueDate, now);
  const dbStatus = daysLate === 0 ? "paid_on_time" : "paid_late";

  const existingMetaDoc = await findDoc<PaymentMetaData>("payment", paymentId);
  const momoRef = existingMetaDoc?.data.momo_ref ?? (existingMetaDoc?.data.mode === "momo_api" ? payment.transaction_ref : null);
  const finalRef =
    transactionRef?.trim() ||
    (actor.method === "momo_api" && momoRef ? momoRef : null) ||
    (momoRef && !String(payment.transaction_ref ?? "").startsWith("AWAITING-") ? String(momoRef) : `OWNER-CONF-${payment.receipt_code}`);

  const { data: updated, error: updErr } = await db
    .from("payments")
    .update({
      status: dbStatus,
      paid_at: now.toISOString(),
      days_late: daysLate,
      transaction_ref: finalRef,
    })
    .eq("id", paymentId)
    .select("*")
    .single();
  if (updErr || !updated) throw new HttpError(500, updErr?.message ?? "Failed to verify payment.");

  const leaseRow = (lease as LeaseRow | null) ?? null;
  const rentRw = existingMetaDoc?.data.rent_rwf ?? (leaseRow ? leaseRow.monthly_rent_rwf + leaseRow.service_charge_rwf : payment.rent_amount_paid_rwf ?? 0);
  const feeRw = payment.platform_fee_rwf || RENT_VERIFICATION_FEE_RWF;
  const baseMeta: PaymentMetaData = existingMetaDoc?.data ?? {
    payment_id: paymentId,
    lease_id: payment.lease_id,
    tenant_id: payment.tenant_id,
    owner_id: leaseRow?.owner_id ?? "",
    billing_month: payment.billing_month ?? "",
    method: payment.payment_method,
    phone: "",
    mode: actor.method === "momo_api" ? "momo_api" : "manual_confirmation",
    instructions: "",
    momo_ref: momoRef,
    rent_rwf: rentRw,
    fee_rwf: feeRw,
    total_rwf: rentRw + feeRw,
  };
  await savePaymentMeta(
    paymentId,
    payment.tenant_id,
    "verified",
    {
      ...baseMeta,
      confirmed_at: now.toISOString(),
      confirmed_by: actor.userId,
      confirmed_method: actor.method,
      transaction_ref: finalRef,
      state_note: null,
    },
  );

  await recomputeTrustScore(payment.tenant_id);

  const tenantName = (await db.from("users").select("full_name").eq("id", payment.tenant_id).maybeSingle()).data?.full_name ?? "Tenant";
  const amountLabel = formatRwfLocal(rentRw);

  if (leaseRow) {
    await notifyUser({
      userId: leaseRow.owner_id,
      title: "Verified rent payment received",
      body: `${tenantName} — ${amountLabel} rent confirmed for ${updated.billing_month ?? "this month"} (receipt ${updated.receipt_code}).`,
      type: "payment_verified",
      href: "/owner/reports",
      sendSms: true,
      dedupeKey: `pay-verified-owner-${payment.id}`,
    });
  }
  await notifyUser({
    userId: payment.tenant_id,
    title: "Rent payment verified — Trust Score updated",
    body: `Receipt ${updated.receipt_code} verified for ${amountLabel}. Your Trust Score (/100) has been recalculated.`,
    title_key: "ui.notif.verified.title",
    body_key: "ui.notif.verified.body",
    vars: { code: updated.receipt_code, amount: amountLabel },
    type: "payment_verified",
    href: "/tenant/receipts",
    sendSms: true,
    dedupeKey: `pay-verified-tenant-${payment.id}`,
  });

  return updated as PaymentRow;
}

export async function rejectPayment(paymentId: string, reason?: string): Promise<PaymentRow> {
  const db = getServerSupabase();
  const { data: existing } = await db.from("payments").select("*").eq("id", paymentId).maybeSingle();
  if (!existing) throw new HttpError(404, "Payment record not found.");
  const payment = existing as PaymentRow;
  if (isPaymentVerified(payment)) throw new HttpError(400, "A verified payment cannot be rejected.");

  const { data: updated, error } = await db
    .from("payments")
    .update({ status: "unpaid", paid_at: null, days_late: 0 })
    .eq("id", paymentId)
    .select("*")
    .single();
  if (error || !updated) throw new HttpError(400, error?.message ?? "Payment cannot be rejected.");

  const existingMetaDoc = await findDoc<PaymentMetaData>("payment", paymentId);
  const baseMeta: PaymentMetaData = existingMetaDoc?.data ?? {
    payment_id: paymentId,
    lease_id: payment.lease_id,
    tenant_id: payment.tenant_id,
    owner_id: "",
    billing_month: payment.billing_month ?? "",
    method: payment.payment_method,
    phone: "",
    mode: "manual_confirmation",
    instructions: "",
    momo_ref: null,
    rent_rwf: payment.rent_amount_paid_rwf ?? 0,
    fee_rwf: payment.platform_fee_rwf,
    total_rwf: payment.total_paid_rwf ?? payment.platform_fee_rwf,
  };
  await savePaymentMeta(paymentId, payment.tenant_id, "rejected", {
    ...baseMeta,
    state_note: reason?.trim() || "Landlord reported funds not received on the stated account.",
  });

  await notifyUser({
    userId: payment.tenant_id,
    title: "Payment could not be verified",
    body: `Payment request ${payment.receipt_code} was marked not received by your landlord.${reason ? ` Note: ${reason}` : ""} Please check your transfer reference and submit a new payment.`,
    title_key: "ui.notif.rejected.title",
    body_key: "ui.notif.rejected.body",
    vars: { code: payment.receipt_code, note: reason ? ` ${reason}` : "" },
    type: "payment_rejected",
    href: "/tenant/pay",
    sendSms: true,
    dedupeKey: `pay-rejected-${paymentId}-${Date.now()}`,
  });
  return updated as PaymentRow;
}

export async function reconcileMomoPayment(
  payment: PaymentRow,
  knownEntry?: { id: string; status: string; data: PaymentMetaData },
): Promise<PaymentRow> {
  if (isPaymentVerified(payment)) return payment;
  const entry = knownEntry ?? (await findDoc<PaymentMetaData>("payment", payment.id));
  const mode = entry?.data.mode ?? "manual_confirmation";
  if (mode !== "momo_api" || !isMomoConfigured() || entry?.status !== "pending") return payment;
  const refId = entry.data.momo_ref || payment.transaction_ref;
  if (!refId) return payment;
  try {
    const status = await momoGetRequestStatus(refId);
    if (status === "SUCCESSFUL") {
      return settlePaymentVerified(payment.id, refId, { userId: "momo-collection-api", method: "momo_api" });
    }
    if (status === "FAILED") {
      await updateDoc<PaymentMetaData & Record<string, unknown>>("payment", entry.id, {
        status: "failed",
        data: { state_note: "MTN MoMo reported the request failed, declined, or timed out." },
      });
      await notifyUser({
        userId: payment.tenant_id,
        title: "Mobile Money payment failed",
        body: `Your MTN MoMo payment ${payment.receipt_code} was declined, cancelled, or timed out. You can submit a new payment.`,
        title_key: "ui.notif.momoFailed.title",
        body_key: "ui.notif.momoFailed.body",
        vars: { code: payment.receipt_code },
        type: "payment_rejected",
        href: "/tenant/pay",
        dedupeKey: `pay-failed-${payment.id}`,
      });
    }
  } catch {
    // Keep pending if provider status endpoint is temporarily unreachable.
  }
  return payment;
}
