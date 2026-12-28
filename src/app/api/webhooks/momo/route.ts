import { NextResponse } from "next/server";
import type { PaymentRow } from "@/lib/data";
import { getServerSupabase, momoConfig } from "@/lib/server/config";
import { reconcileMomoPayment, settlePaymentVerified } from "@/lib/server/payments";
import { isPaymentVerified } from "@/lib/data";

export const dynamic = "force-dynamic";

/**
 * MTN MoMo Collection callback endpoint.
 * Security: never trusts the webhook body alone. Looks up the local pending record
 * and verifies the transaction status directly with MTN's status API before settling.
 */
export async function POST(req: Request) {
  const cfg = momoConfig();
  if (cfg.webhookSecret) {
    const supplied = req.headers.get("x-momo-webhook-secret") || new URL(req.url).searchParams.get("secret");
    if (supplied !== cfg.webhookSecret) {
      return NextResponse.json({ error: "Invalid webhook secret." }, { status: 401 });
    }
  }

  const externalRef = req.headers.get("x-reference-id") ?? "";
  const body = (await req.json().catch(() => ({}))) as { externalId?: string; status?: string };
  const db = getServerSupabase();

  let query = db.from("payments").select("*").limit(1);
  if (externalRef) query = query.eq("transaction_ref", externalRef);
  else if (body.externalId) query = query.eq("receipt_code", body.externalId);
  else return NextResponse.json({ error: "Missing reference." }, { status: 400 });

  const { data } = await query;
  const payment = data?.[0] as PaymentRow | undefined;
  if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
  if (isPaymentVerified(payment)) return NextResponse.json({ ok: true, status: "already_verified" });

  const refId = externalRef || payment.transaction_ref || "";
  const settled = refId ? await settleViaStatusCheck(payment.id, refId) : await reconcileMomoPayment(payment);
  return NextResponse.json({ ok: true, verified: isPaymentVerified(settled) });
}

async function settleViaStatusCheck(paymentId: string, refId: string) {
  const db = getServerSupabase();
  const { data } = await db.from("payments").select("*").eq("id", paymentId).maybeSingle();
  const current = data as PaymentRow;
  try {
    const { momoGetRequestStatus } = await import("@/lib/server/payments");
    const status = await momoGetRequestStatus(refId);
    if (status === "SUCCESSFUL") {
      return settlePaymentVerified(paymentId, refId, { userId: "momo-webhook", method: "momo_api" });
    }
  } catch {
    // fall through to standard reconcile
  }
  return reconcileMomoPayment(current);
}
