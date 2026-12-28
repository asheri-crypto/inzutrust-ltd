import { NextResponse } from "next/server";
import { isPaymentVerified, type LeaseRow, type PaymentRow } from "@/lib/data";
import { authenticateRequest, handleRouteError, HttpError, requireOwner } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { rejectPayment, settlePaymentVerified } from "@/lib/server/payments";
import { recomputeTrustScore } from "@/lib/server/trust";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireOwner(auth);
    const { user } = auth;
    const body = (await req.json()) as {
      payment_id?: string;
      action?: string;
      transaction_ref?: string;
      reason?: string;
    };
    if (!body.payment_id) throw new HttpError(400, "Payment ID is required.");

    const db = getServerSupabase();
    const { data: paymentRow } = await db.from("payments").select("*").eq("id", body.payment_id).maybeSingle();
    if (!paymentRow) throw new HttpError(404, "Payment not found.");
    const payment = paymentRow as PaymentRow;

    const { data: leaseRow } = await db.from("leases").select("*").eq("id", payment.lease_id).maybeSingle();
    if (!leaseRow) throw new HttpError(404, "Associated lease not found.");
    if ((leaseRow as LeaseRow).owner_id !== user.id) {
      throw new HttpError(403, "Only the property owner on this lease can confirm or reject this payment.");
    }

    if (body.action === "reject") {
      const updated = await rejectPayment(payment.id, body.reason);
      return NextResponse.json({ payment: updated, lifecycle_status: "rejected" });
    }

    if (isPaymentVerified(payment)) {
      const freshScore = await recomputeTrustScore(payment.tenant_id);
      return NextResponse.json({ payment, lifecycle_status: "verified", tenantScore: freshScore });
    }

    const updated = await settlePaymentVerified(payment.id, body.transaction_ref, {
      userId: user.id,
      method: "owner",
    });
    const freshScore = await recomputeTrustScore(payment.tenant_id);
    return NextResponse.json({ payment: updated, lifecycle_status: "verified", tenantScore: freshScore });
  } catch (error) {
    return handleRouteError(error);
  }
}
